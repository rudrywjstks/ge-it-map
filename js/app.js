import { initializeMap } from "./map.js";
import { loadInstitutions } from "./data.js";
import { initializeGradeFilter, initializeInstitutionMarkers, initializeInstitutionTypeLegend } from "./markers.js";
import { initializeInstitutionDetails } from "./details.js";

const mapElement = document.querySelector("#map");
const mapStatus = document.querySelector("#map-status");
const boundaryStatus = document.querySelector("#boundary-status");
const resetButton = document.querySelector("#map-reset");
const directInstitutions = document.querySelector("#direct-institutions");
const params = new URLSearchParams(window.location.search);
const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const localPreview = localHost && params.get("fixture") === "1";
const fixtureScenarios = new Map([
  ["colocated", "institutions-colocated-test.xlsx"],
  ["types", "institutions-types-test.xlsx"],
]);
const fixtureName = fixtureScenarios.get(params.get("scenario")) ?? "institutions-test.xlsx";
const fixtureUrl = localPreview ? new URL(`../tests/fixtures/${fixtureName}`, import.meta.url) : undefined;
let markerLayer;
let setOverviewBounds;

document.querySelector("#fixture-notice").hidden = !localPreview;
initializeGradeFilter(document.querySelector("#grade-filters"), grades => markerLayer?.setGrades(grades));
initializeInstitutionTypeLegend(document.querySelector("#institution-type-legend"));
const details = initializeInstitutionDetails(document.querySelector("#institution-details"), () => markerLayer?.clearSelection(true));
mapElement.addEventListener("institutionselect", event => details.showInstitution(event.detail.institution));

async function loadBoundaries(addBoundaries) {
  try {
    const response = await fetch(new URL("../data/gyeonggi.geojson", import.meta.url));
    if (!response.ok) {
      throw new Error(`GeoJSON HTTP ${response.status}`);
    }
    addBoundaries(await response.json());
  } catch (error) {
    boundaryStatus.hidden = false;
    console.warn("경기도 경계를 불러오지 못했습니다.", error);
  }
}

if (window.L) {
  mapStatus.textContent = "지도를 불러오는 중입니다.";
  mapStatus.hidden = false;

  const { map, tiles, resetView, addBoundaries, setOverviewBounds: updateOverview } = initializeMap(window.L, mapElement);
  if (localHost && params.get("coords") === "1") {
    import("./coordinates.js").then(({ enableCoordinatePicker }) => enableCoordinatePicker(map, window.L)).catch(error => {
      console.warn("좌표 추출 기능을 불러오지 못했습니다.", error);
    });
  }
  markerLayer = initializeInstitutionMarkers(window.L, map, document.querySelector("#institution-picker"));
  directInstitutions.checked = false;
  directInstitutions.disabled = false;
  directInstitutions.addEventListener("change", () => markerLayer.setShowDirectInstitutions(directInstitutions.checked));
  setOverviewBounds = updateOverview;
  resetButton.addEventListener("click", resetView);
  resetButton.disabled = false;

  tiles.once("tileload", () => {
    mapStatus.hidden = true;
  });

  tiles.on("load", () => {
    if (!mapStatus.hidden) {
      mapStatus.textContent = "지도 배경을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.";
    }
  });

  loadBoundaries(data => addBoundaries(data, !localPreview));
} else {
  mapStatus.textContent = "지도 기능을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.";
  mapStatus.hidden = false;
}

loadInstitutions(fixtureUrl).then(({ institutions, issues, rejectedRows }) => {
  const mapEligible = institutions.filter(institution => institution.mapEligible).length;
  console.info(`[GE-IT MAP] 기관정보 로딩 완료 · 기관 ${institutions.length}건 · 지도 대상 ${mapEligible}건 · 제외 ${rejectedRows}행 · 검증 사항 ${issues.length}건`);
  if (issues.length) console.table(issues);
  if (!markerLayer) return;

  details.setInstitutions(institutions);
  const bounds = markerLayer.setInstitutions(institutions);
  if (localPreview && bounds.isValid()) {
    // 가상 좌표는 경기도 밖에 있으므로 로컬 미리보기의 지도 범위만 조정한다.
    setOverviewBounds(bounds.pad(0.16));
  }
}).catch(error => {
  console.warn(`[GE-IT MAP] 기관정보 로딩 실패 · ${error.message}`);
});
