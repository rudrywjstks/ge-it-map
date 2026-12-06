import { websiteUrl } from "./data.js";
import { getGrade } from "./markers.js";

const populationFormatter = new Intl.NumberFormat("ko-KR");
const districtSizes = [
  { minimum: 700_000, label: "대규모" },
  { minimum: 300_000, label: "중규모" },
  { minimum: 0, label: "소규모" },
];
const unknown = "미확인";
const notApplicable = "해당 없음";
const mapSearchUrls = {
  naver: "https://map.naver.com/p/search/",
  kakao: "https://map.kakao.com/link/search/",
};

function nameKey(name) {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

function hasPopulation(population) {
  return Number.isSafeInteger(population) && population >= 0;
}

export function classifyDistrictSize(type, population) {
  if (type !== "교육지원청") return notApplicable;
  if (!hasPopulation(population)) return unknown;
  return districtSizes.find(({ minimum }) => population >= minimum).label;
}

export function initializeInstitutionDetails(panel, onClose) {
  const heading = panel.querySelector("h2");
  const close = panel.querySelector("#details-close");
  const empty = panel.querySelector("#details-empty");
  const content = panel.querySelector("#details-content");
  const mapLinks = content.querySelectorAll("[data-map-service]");
  const addressOption = content.querySelector("#details-map-address");
  const includeAddress = addressOption.querySelector("input");
  const fields = Object.fromEntries([...content.querySelectorAll("[data-detail]")]
    .map(element => [element.dataset.detail, element]));
  const nameCounts = new Map();
  let selectedInstitution;

  function setInstitutions(institutions) {
    nameCounts.clear();
    for (const institution of institutions) {
      const key = nameKey(institution.name);
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
    }
  }

  function updateMapLinks() {
    if (!selectedInstitution) return;
    const { name, address } = selectedInstitution;
    const query = includeAddress.checked && address ? `${name} ${address}` : name;
    const search = encodeURIComponent(query);
    for (const link of mapLinks) {
      link.href = `${mapSearchUrls[link.dataset.mapService]}${search}`;
    }
  }

  close.addEventListener("click", onClose);
  includeAddress.addEventListener("change", updateMapLinks);
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !content.hidden) onClose();
  });

  function showInstitution(institution) {
    selectedInstitution = institution;
    empty.hidden = Boolean(institution);
    close.hidden = content.hidden = !institution;
    if (!institution) return;

    const grade = getGrade(institution.grade);
    const districtMissing = institution.type === "교육지원청" ? unknown : notApplicable;
    const populationAvailable = hasPopulation(institution.population);
    fields.name.textContent = institution.name;
    fields.type.textContent = institution.type;
    fields.grade.className = `details-grade ${grade.style}`;
    fields.grade.textContent = grade.label;
    fields.size.textContent = classifyDistrictSize(institution.type, institution.population);
    fields.address.textContent = institution.address ?? unknown;
    fields.district.textContent = institution.district ?? districtMissing;
    fields.population.textContent = populationAvailable ? `${populationFormatter.format(institution.population)}명` : districtMissing;
    fields.referenceDate.textContent = institution.referenceDate ?? (populationAvailable ? unknown : districtMissing);
    fields.source.textContent = institution.source ?? unknown;

    const url = websiteUrl(institution.website);
    fields.website.textContent = unknown;
    if (url) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "공식 홈페이지 열기 (새 탭)";
      fields.website.replaceChildren(link);
    }

    addressOption.hidden = !institution.address;
    includeAddress.checked = Boolean(institution.address && nameCounts.get(nameKey(institution.name)) > 1);
    updateMapLinks();

    heading.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 48rem)").matches) {
      panel.scrollIntoView({ block: "start" });
    }
  }

  return { showInstitution, setInstitutions };
}
