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
const pinShapes = {
  교육지원청: { path: "M12 32C9 27 1 19.5 1 12a11 11 0 0 1 22 0c0 7.5-8 15-11 20Z", anchorY: 32, badgeY: 12 },
  본청: { path: "M2 2H22V22H18L12 32L6 22H2Z", anchorY: 32, badgeY: 12 },
  직속기관: { path: "M12 3L23 16L12 29L1 16Z", anchorY: 16, badgeY: 16 },
  "혼합 그룹": { path: "M7 2H17L22 9V21L12 32L2 21V9Z", anchorY: 32, badgeY: 14 },
};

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

function createPin(shape, count) {
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("class", "institution-pin");
  svg.setAttribute("viewBox", "0 0 24 32");
  svg.setAttribute("width", pinSize[0]);
  svg.setAttribute("height", pinSize[1]);
  svg.setAttribute("aria-hidden", "true");

  const outline = document.createElementNS(svgNamespace, "path");
  outline.setAttribute("d", shape.path);
  svg.append(outline);

  if (count === 1) {
    const dot = document.createElementNS(svgNamespace, "circle");
    dot.setAttribute("cx", "12");
    dot.setAttribute("cy", shape.badgeY);
    dot.setAttribute("r", "3.2");
    svg.append(dot);
  } else {
    const number = document.createElementNS(svgNamespace, "text");
    number.setAttribute("x", "12");
    number.setAttribute("y", shape.badgeY);
    number.textContent = String(count);
    svg.append(number);
  }

  return svg;
}

export function initializeInstitutionTypeLegend(list) {
  for (const [type, shape] of Object.entries(pinShapes)) {
    const item = document.createElement("li");
    const pin = createPin(shape, type === "혼합 그룹" ? 2 : 1);
    pin.setAttribute("class", "institution-type-symbol");
    item.append(pin, type);
    list.append(item);
  }
}

function createMarker(leaflet, institutions, pickerId, activate) {
  const first = institutions[0];
  const count = institutions.length;
  const grade = getGrade(first.grade);
  const color = institutions.every(institution => institution.grade === first.grade) ? grade.style : "grade-mixed";
  const type = institutions.every(institution => institution.type === first.type) ? first.type : "혼합 그룹";
  const shape = pinShapes[type];
  const caption = institutions.map(institution => institution.displayName || institution.name).join(" · ");
  const accessibleName = count === 1 ? `${first.name} (${grade.label})` :
    `같은 위치의 기관 ${count}곳 보기 (${institutions.map(institution => institution.name).join(", ")})`;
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
  const pin = createPin(shape, count);
  pin.style.setProperty("--pin-anchor-y", `${shape.anchorY}px`);
  button.append(pin, name);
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
      // SVG 내부의 꼭짓점 또는 중심을 터치 영역 기준의 지도 좌표에 맞춘다.
      iconAnchor: [touchSize / 2, touchSize - pinSize[1] + shape.anchorY],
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
