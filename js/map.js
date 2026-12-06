// 경계 파일을 불러오기 전이나 불러오지 못했을 때 사용하는 기본 지도 범위 (WGS84).
const fallbackBounds = [
  [36.88, 126.36],
  [38.30, 127.86],
];
const overviewPadding = [24, 24];
const worldRing = [[-85, -180], [-85, 180], [85, 180], [85, -180]];
const boundaryAttribution = '경계 <a href="https://sgis.kostat.go.kr">SGIS</a> · <a href="https://github.com/vuski/admdongkor">admdongkor</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)';

function isPosition(position) {
  return Array.isArray(position) && position.length === 2 &&
    position.every(Number.isFinite) && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
}

function isRing(ring) {
  return Array.isArray(ring) && ring.length >= 4 && ring.every(isPosition) &&
    ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
}

function createBoundaryLayers(leaflet, data) {
  if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    throw new Error("경계 데이터는 GeoJSON FeatureCollection이어야 합니다.");
  }

  const province = data.features.find(feature => feature?.properties?.kind === "province");
  const municipalities = data.features.find(feature => feature?.properties?.kind === "municipal-boundaries");
  const polygons = province?.geometry?.coordinates;
  if (province?.geometry?.type !== "MultiPolygon" || !Array.isArray(polygons) || !polygons.length ||
      !polygons.every(polygon => Array.isArray(polygon) && polygon.length && polygon.every(isRing))) {
    throw new Error("경기도 외곽 경계 좌표가 올바르지 않습니다.");
  }

  const outline = leaflet.geoJSON(province, {
    pane: "boundaryLines",
    interactive: false,
    smoothFactor: 0,
    fill: false,
    color: "#12645a",
    weight: 2.5,
    opacity: 1,
  });
  const bounds = outline.getBounds();
  if (!bounds.isValid() || !leaflet.latLngBounds(fallbackBounds).pad(0.2).contains(bounds)) {
    throw new Error("경기도 경계가 예상 지도 범위를 벗어났습니다.");
  }

  // Even-odd 채움은 도서와 폴리곤 내부의 구멍까지 마스크에 반영한다.
  const provinceRings = polygons.flatMap(polygon => polygon.map(ring =>
    ring.map(([longitude, latitude]) => [latitude, longitude])
  ));
  const mask = leaflet.polygon([worldRing, ...provinceRings], {
    pane: "boundaryMask",
    interactive: false,
    smoothFactor: 0,
    stroke: false,
    fillColor: "#fff",
    fillOpacity: 0.72,
    fillRule: "evenodd",
  });
  const layers = [mask];

  if (municipalities) {
    const lines = municipalities.geometry?.coordinates;
    if (municipalities.geometry?.type !== "MultiLineString" || !Array.isArray(lines) ||
        !lines.every(line => Array.isArray(line) && line.length >= 2 && line.every(isPosition))) {
      throw new Error("시·군 경계 좌표가 올바르지 않습니다.");
    }
    layers.push(leaflet.geoJSON(municipalities, {
      pane: "boundaryLines",
      interactive: false,
      smoothFactor: 0,
      color: "#12645a",
      weight: 1,
      opacity: 0.52,
    }));
  }

  layers.push(outline);
  return { bounds, layers: leaflet.layerGroup(layers) };
}

export function initializeMap(leaflet, mapElement) {
  const map = leaflet.map(mapElement, {
    zoomControl: false,
    zoomSnap: 0.25,
    maxBoundsViscosity: 1,
    maxZoom: 19,
  });
  let overviewBounds = leaflet.latLngBounds(fallbackBounds);

  function resetView() {
    map.fitBounds(overviewBounds, { padding: overviewPadding, animate: false });
  }

  function updateViewLimits(fitOverview) {
    // 이전 최소 줌이 새 화면 크기의 맞춤 줌 계산에 영향을 주지 않게 한다.
    map.setMinZoom(0);
    const padding = leaflet.point(overviewPadding).multiplyBy(2);
    const overviewZoom = map.getBoundsZoom(overviewBounds, false, padding);
    map.setMaxBounds(overviewBounds.pad(0.55));
    map.setMinZoom(overviewZoom);
    if (fitOverview) {
      resetView();
    }
  }

  leaflet.control.zoom({
    zoomInTitle: "확대",
    zoomOutTitle: "축소",
  }).addTo(map);

  // 타일(200) 위, 일반 오버레이(400)와 기관 마커(600) 아래에 표시한다.
  const maskPane = map.createPane("boundaryMask");
  maskPane.style.zIndex = "350";
  maskPane.style.pointerEvents = "none";
  const linePane = map.createPane("boundaryLines");
  linePane.style.zIndex = "360";
  linePane.style.pointerEvents = "none";

  updateViewLimits(true);
  const initialCenter = map.getCenter();
  map.on("resize", () => updateViewLimits(map.getZoom() === map.getMinZoom()));

  const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  function setOverviewBounds(bounds, fitOverview = true) {
    overviewBounds = bounds;
    updateViewLimits(fitOverview);
  }

  function addBoundaries(data, fitToBoundary = true) {
    const { bounds, layers } = createBoundaryLayers(leaflet, data);
    const stillAtInitialView = map.getZoom() === map.getMinZoom() && map.getCenter().equals(initialCenter, 0.005);
    layers.addTo(map);
    if (fitToBoundary) setOverviewBounds(bounds, stillAtInitialView);
    map.attributionControl.addAttribution(boundaryAttribution);
  }

  return { map, tiles, resetView, addBoundaries, setOverviewBounds };
}
