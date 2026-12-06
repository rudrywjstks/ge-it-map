import { initializeMap } from "./map.js";

const mapElement = document.querySelector("#map");
const mapStatus = document.querySelector("#map-status");
const boundaryStatus = document.querySelector("#boundary-status");
const resetButton = document.querySelector("#map-reset");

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

  const { tiles, resetView, addBoundaries } = initializeMap(window.L, mapElement);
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

  loadBoundaries(addBoundaries);
} else {
  mapStatus.textContent = "지도 기능을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침해 주세요.";
  mapStatus.hidden = false;
}
