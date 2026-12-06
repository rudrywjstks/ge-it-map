function coordinatePopup({ lat, lng }, updatePopup) {
  const latitude = lat.toFixed(6);
  const longitude = lng.toFixed(6);
  const content = document.createElement("div");
  content.className = "coordinate-content";
  const heading = document.createElement("strong");
  heading.textContent = "WGS84 좌표";
  const status = document.createElement("div");
  status.className = "coordinate-copy-status";
  status.setAttribute("role", "status");
  const manualCopy = document.createElement("textarea");
  manualCopy.rows = 1;
  manualCopy.readOnly = true;
  manualCopy.hidden = true;
  manualCopy.setAttribute("aria-label", "직접 복사할 좌표");
  let latestCopy = 0;

  function copyButton(label, value) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "coordinate-copy";
    button.textContent = label;
    let resetLabel;

    button.addEventListener("click", async () => {
      const attempt = ++latestCopy;
      try {
        await navigator.clipboard.writeText(value);
        if (attempt === latestCopy) {
          manualCopy.hidden = true;
          status.textContent = "";
        }
        clearTimeout(resetLabel);
        button.textContent = "복사 완료";
        resetLabel = setTimeout(() => { button.textContent = label; }, 1000);
      } catch {
        if (attempt !== latestCopy) return;
        clearTimeout(resetLabel);
        button.textContent = label;
        status.textContent = "선택된 좌표를 Ctrl+C 또는 ⌘C로 복사하세요.";
        manualCopy.value = value;
        manualCopy.hidden = false;
        if (!content.isConnected) return;
        updatePopup();
        manualCopy.focus({ preventScroll: true });
        manualCopy.select();
      }
    });

    return button;
  }

  content.append(heading);
  for (const [label, column, value] of [["위도", "G", latitude], ["경도", "H", longitude]]) {
    const row = document.createElement("div");
    row.className = "coordinate-row";
    const caption = document.createElement("div");
    caption.className = "coordinate-caption";
    caption.textContent = `${label} · Excel ${column}열`;
    const coordinate = document.createElement("div");
    coordinate.className = "coordinate-value";
    coordinate.textContent = value;
    const field = document.createElement("div");
    field.append(caption, coordinate);
    row.append(field, copyButton(`${label} 복사`, value));
    content.append(row);
  }

  const copyBoth = copyButton("위도·경도 한 번에 복사", `${latitude}\t${longitude}`);
  copyBoth.classList.add("coordinate-copy-both");
  content.append(copyBoth, status, manualCopy);
  return content;
}

export function enableCoordinatePicker(map, leaflet) {
  const pane = map.createPane("coordinateCross");
  pane.style.zIndex = "660";
  pane.style.pointerEvents = "none";
  const cross = leaflet.marker(map.getCenter(), {
    pane: "coordinateCross",
    interactive: false,
    keyboard: false,
    icon: leaflet.divIcon({ className: "coordinate-cross", iconSize: [18, 18], iconAnchor: [9, 9] }),
  });
  const popup = leaflet.popup({ className: "coordinate-popup", offset: [0, -9] });
  popup.on("remove", () => cross.remove());

  // 마커 위에서도 좌표를 읽을 수 있도록 Leaflet의 이벤트 전파 처리보다 먼저 수신한다.
  map.getContainer().addEventListener("contextmenu", event => {
    if (event.button !== 2 || event.target.closest(".leaflet-control, .leaflet-popup")) return;

    event.preventDefault();
    const location = map.mouseEventToLatLng(event);
    cross.setLatLng(location).addTo(map);
    popup.setLatLng(location).setContent(coordinatePopup(location, () => popup.update())).openOn(map);
  }, { capture: true });
}
