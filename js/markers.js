const allGrades = "all";
const grades = [
  { value: "1", label: "1급지", style: "grade-one", symbol: "1" },
  { value: "2", label: "2급지", style: "grade-two", symbol: "2" },
  { value: "3", label: "3급지", style: "grade-three", symbol: "3" },
  { value: "비적용", label: "비적용", style: "grade-exempt", symbol: "비" },
  { value: "미확인", label: "미확인", style: "grade-unknown", symbol: "?" },
];
const markerSize = 24;

export function initializeGradeFilter(list, onChange) {
  const options = [{ value: allGrades, label: "전체" }, ...grades];
  const buttons = options.map(({ value, label, style }) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.value = value;
    button.className = style ? `grade-filter ${style}` : "grade-filter";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(value === allGrades));
    item.append(button);
    list.append(item);
    return button;
  });

  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const option of buttons) {
        option.setAttribute("aria-pressed", String(option === button));
      }
      onChange(button.value);
    });
  }
}

function createMarker(leaflet, institution) {
  const grade = grades.find(({ value }) => value === institution.grade);
  const caption = `${institution.name} (${grade.label})`;
  const content = document.createElement("div");
  content.setAttribute("role", "img");
  content.setAttribute("aria-label", caption);

  const badge = document.createElement("span");
  badge.className = "institution-marker-badge";
  badge.textContent = grade.symbol;

  const name = document.createElement("span");
  name.className = "institution-marker-name";
  name.textContent = institution.name;
  name.title = caption;
  content.append(badge, name);

  return leaflet.marker([institution.latitude, institution.longitude], {
    pane: "markerPane",
    interactive: false,
    keyboard: false,
    icon: leaflet.divIcon({
      className: `institution-marker ${grade.style}`,
      html: content,
      iconSize: [markerSize, markerSize],
      iconAnchor: [markerSize / 2, markerSize / 2],
    }),
  });
}

export function initializeInstitutionMarkers(leaflet, map) {
  const layer = leaflet.layerGroup().addTo(map);
  let entries = [];
  let selectedGrade = allGrades;

  function render() {
    layer.clearLayers();
    for (const { institution, marker } of entries) {
      if (institution.defaultVisible === true &&
          (selectedGrade === allGrades || selectedGrade === institution.grade)) {
        layer.addLayer(marker);
      }
    }
  }

  return {
    setInstitutions(institutions) {
      // 좌표를 키로 사용하지 않아 동일 위치의 기관도 각각 유지한다.
      entries = institutions.filter(institution => institution.mapEligible === true).map(institution => ({
        institution,
        marker: createMarker(leaflet, institution),
      }));
      render();
      return leaflet.latLngBounds(entries
        .filter(({ institution }) => institution.defaultVisible === true)
        .map(({ marker }) => marker.getLatLng()));
    },
    setGrade(grade) {
      selectedGrade = grade;
      render();
    },
  };
}
