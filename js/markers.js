const allGrades = "all";
const grades = [
  { value: "1", label: "1급지", style: "grade-one" },
  { value: "2", label: "2급지", style: "grade-two" },
  { value: "3", label: "3급지", style: "grade-three" },
  { value: "비적용", label: "비적용", style: "grade-exempt" },
  { value: "미확인", label: "미확인", style: "grade-unknown" },
];
const gradeByValue = new Map(grades.map(grade => [grade.value, grade]));
const pinSize = [24, 32];
const touchSize = 44;
const svgNamespace = "http://www.w3.org/2000/svg";

export function getGrade(value) {
  return gradeByValue.get(value) ?? gradeByValue.get("미확인");
}

export function initializeGradeFilter(list, onChange) {
  const selected = new Set(gradeByValue.keys());
  const options = [{ value: allGrades, label: "전체" }, ...grades];
  const buttons = options.map(({ value, label, style }) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.value = value;
    button.className = style ? `grade-filter ${style}` : "grade-filter";
    button.textContent = label;
    button.setAttribute("aria-pressed", "true");
    item.append(button);
    list.append(item);
    return button;
  });

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const value = button.value;
      if (value === allGrades) {
        for (const grade of grades) selected.add(grade.value);
      } else if (selected.has(value)) {
        selected.delete(value);
      } else {
        selected.add(value);
      }
      for (const option of buttons) {
        const pressed = option.value === allGrades ? selected.size === grades.length : selected.has(option.value);
        option.setAttribute("aria-pressed", String(pressed));
      }
      onChange(new Set(selected));
    });
  }
}

function createPin(count) {
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("class", "institution-pin");
  svg.setAttribute("viewBox", "0 0 24 32");
  svg.setAttribute("width", pinSize[0]);
  svg.setAttribute("height", pinSize[1]);
  svg.setAttribute("aria-hidden", "true");

  const shape = document.createElementNS(svgNamespace, "path");
  shape.setAttribute("d", "M12 32C9 27 1 19.5 1 12a11 11 0 0 1 22 0c0 7.5-8 15-11 20Z");
  svg.append(shape);

  if (count === 1) {
    const dot = document.createElementNS(svgNamespace, "circle");
    dot.setAttribute("cx", "12");
    dot.setAttribute("cy", "12");
    dot.setAttribute("r", "3.2");
    svg.append(dot);
  } else {
    const number = document.createElementNS(svgNamespace, "text");
    number.setAttribute("x", "12");
    number.setAttribute("y", "12");
    number.textContent = String(count);
    svg.append(number);
  }

  return svg;
}

function createMarker(leaflet, institutions, pickerId, activate) {
  const first = institutions[0];
  const count = institutions.length;
  const grade = getGrade(first.grade);
  const color = institutions.every(institution => institution.grade === first.grade) ? grade.style : "grade-mixed";
  const caption = count === 1 ? first.name : `${first.name} 외 ${count - 1}곳`;
  const accessibleName = count === 1 ? `${first.name} (${grade.label})` : `${caption}, 같은 위치의 기관 ${count}곳 보기`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "institution-marker-button";
  button.setAttribute("aria-label", accessibleName);
  if (count > 1) {
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", pickerId);
  }
  const name = document.createElement("span");
  name.className = "institution-marker-name";
  name.textContent = caption;
  name.title = accessibleName;
  button.append(createPin(count), name);
  leaflet.DomEvent.disableClickPropagation(button);
  button.addEventListener("pointerenter", event => button.classList.toggle("is-hovered", event.pointerType === "mouse"));
  button.addEventListener("pointerleave", () => button.classList.remove("is-hovered"));
  button.addEventListener("click", () => activate(institutions, button));

  return leaflet.marker([first.latitude, first.longitude], {
    pane: "markerPane",
    interactive: false,
    keyboard: false,
    icon: leaflet.divIcon({
      className: `institution-marker ${color}`,
      html: button,
      iconSize: [touchSize, touchSize],
      // 핀 SVG의 하단 중앙을 터치 영역의 하단 중앙에 맞춘다.
      iconAnchor: [touchSize / 2, touchSize],
    }),
  });
}

export function initializeInstitutionMarkers(leaflet, map, picker) {
  const layer = leaflet.layerGroup().addTo(map);
  const choices = picker.querySelector("ul");
  let institutions = [];
  let selectedGrades = new Set(gradeByValue.keys());
  let showDirectInstitutions = false;
  let activeButton;
  let selectedCode = null;
  let selectedButton;

  function closePicker(restoreFocus = false) {
    if (!activeButton) return;
    activeButton.setAttribute("aria-expanded", "false");
    picker.hidden = true;
    choices.replaceChildren();
    if (restoreFocus) activeButton.focus({ preventScroll: true });
    activeButton = undefined;
  }

  function notifySelection(institution) {
    map.getContainer().dispatchEvent(new CustomEvent("institutionselect", {
      bubbles: true,
      detail: { institution },
    }));
  }

  function selectInstitution(institution, trigger) {
    selectedButton?.removeAttribute("aria-current");
    selectedCode = institution.code;
    selectedButton = trigger;
    trigger.setAttribute("aria-current", "true");
    notifySelection(institution);
  }

  function clearSelection(restoreFocus = false) {
    if (selectedCode === null) return;
    const trigger = selectedButton;
    trigger?.removeAttribute("aria-current");
    selectedCode = null;
    selectedButton = undefined;
    notifySelection(null);
    if (restoreFocus) trigger?.focus();
  }

  function activate(group, trigger) {
    if (group.length === 1) {
      closePicker();
      selectInstitution(group[0], trigger);
      return;
    }
    if (activeButton === trigger) {
      closePicker(true);
      return;
    }

    closePicker();
    for (const institution of group) {
      const grade = getGrade(institution.grade);
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "institution-picker-choice";
      const name = document.createElement("span");
      name.textContent = institution.name;
      const label = document.createElement("span");
      label.className = `institution-picker-grade ${grade.style}`;
      label.textContent = grade.label;
      button.append(name, label);
      button.addEventListener("click", () => {
        closePicker();
        selectInstitution(institution, trigger);
      });
      item.append(button);
      choices.append(item);
    }
    activeButton = trigger;
    activeButton.setAttribute("aria-expanded", "true");
    picker.hidden = false;
    choices.querySelector("button").focus({ preventScroll: true });
  }

  picker.querySelector(".institution-picker-close").addEventListener("click", () => closePicker(true));
  picker.addEventListener("keydown", event => {
    if (event.key === "Escape") closePicker(true);
  });
  map.on("click", () => closePicker());

  function render() {
    closePicker();
    layer.clearLayers();
    selectedButton = undefined;
    const groups = new Map();
    for (const institution of institutions) {
      const inScope = institution.defaultVisible === true ||
        (showDirectInstitutions && institution.defaultVisible === false && institution.type === "직속기관");
      if (!inScope || !selectedGrades.has(institution.grade)) continue;

      const key = `${institution.latitude},${institution.longitude}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(institution);
    }
    for (const group of groups.values()) {
      const marker = createMarker(leaflet, group, picker.id, activate);
      layer.addLayer(marker);
      if (group.some(institution => institution.code === selectedCode)) {
        selectedButton = marker.getElement().querySelector("button");
        selectedButton.setAttribute("aria-current", "true");
      }
    }
    if (!selectedButton) clearSelection();
  }

  return {
    setInstitutions(records) {
      institutions = records.filter(institution => institution.mapEligible === true);
      render();
      return leaflet.latLngBounds(institutions.filter(institution => institution.defaultVisible === true)
        .map(({ latitude, longitude }) => [latitude, longitude]));
    },
    clearSelection,
    setGrades(grades) {
      selectedGrades = grades;
      render();
    },
    setShowDirectInstitutions(show) {
      showDirectInstitutions = show;
      render();
    },
  };
}
