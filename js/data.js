// SheetJS CE 0.20.3, 공식 배포처 https://docs.sheetjs.com/docs/getting-started/installation/standalone/
const sheetJsUrl = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
const institutionsUrl = new URL("../data/institutions.xlsx", import.meta.url);
const sheetName = "기관정보";

const headers = {
  기관코드: "code",
  기관명: "name",
  기관유형: "type",
  전보급지: "grade",
  기본표시: "defaultVisible",
  도로명주소: "address",
  위도: "latitude",
  경도: "longitude",
  관할지역: "district",
  주민등록인구: "population",
  홈페이지: "website",
  통계기준일: "referenceDate",
  데이터출처: "source",
  표시명: "displayName",
};
const requiredHeaders = ["기관코드", "기관명", "기관유형", "기본표시"];
const fieldLabels = Object.fromEntries(Object.entries(headers).map(([label, field]) => [field, label]));
const institutionTypes = ["교육지원청", "본청", "직속기관"];
const transferGrades = ["1", "2", "3", "비적용", "미확인"];
const cellAddress = /^([A-Z]+)([1-9]\d*)$/;
const invalidCell = Symbol("invalid Excel cell");

function text(value) {
  return typeof value === "string" ? value.trim() : null;
}

function isBlank(value) {
  return value == null || text(value) === "";
}

function codeText(value) {
  return Number.isSafeInteger(value) && value >= 0 ? String(value) : text(value);
}

function coordinate(value, limit) {
  let number = value;
  if (typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) {
    number = Number(value.trim());
  }
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function populationNumber(value) {
  let number = value;
  if (typeof value === "string" && /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value.trim())) {
    number = Number(value.trim().replaceAll(",", ""));
  }
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function logicalValue(value) {
  if (typeof value === "boolean") return value;
  const upper = text(value)?.toUpperCase();
  if (upper === "TRUE") return true;
  if (upper === "FALSE") return false;
  return null;
}

export function websiteUrl(value) {
  const input = text(value);
  if (!input || !/^https?:\/\//i.test(input)) return null;
  try {
    const url = new URL(input);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function calendarDate(value, sheetJs, date1904) {
  let iso = text(value);
  if (Number.isSafeInteger(value)) {
    const parsed = sheetJs.SSF.parse_date_code(value, { date1904 });
    if (!parsed) return null;
    const { y, m, d } = parsed;
    iso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith("0000")) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

function readRows(sheet) {
  const columns = new Map();
  const seenHeaders = new Set();

  for (const [address, cell] of Object.entries(sheet)) {
    const column = /^([A-Z]+)1$/.exec(address)?.[1];
    if (!column || cell.t === "e") continue;
    const label = text(cell.v);
    if (!Object.hasOwn(headers, label)) continue;
    if (seenHeaders.has(label)) throw new Error(`중복된 열 이름이 있습니다. (${label})`);
    seenHeaders.add(label);
    columns.set(column, headers[label]);
  }

  const missing = requiredHeaders.filter(label => !seenHeaders.has(label));
  if (missing.length) throw new Error(`기관정보 시트에 필수 열이 없습니다. (${missing.join(", ")})`);

  const rows = new Map();
  for (const [address, cell] of Object.entries(sheet)) {
    const match = cellAddress.exec(address);
    if (!match || match[2] === "1") continue;
    const field = columns.get(match[1]);
    if (!field) continue;
    const value = cell.t === "e" ? invalidCell : cell.v;
    if (isBlank(value)) continue;
    const number = Number(match[2]);
    if (!rows.has(number)) rows.set(number, {});
    rows.get(number)[field] = value;
  }
  return [...rows].sort(([left], [right]) => left - right);
}

function normalizeRow(values, report, sheetJs, date1904) {
  function read(field, normalize, expected, required = false) {
    if (isBlank(values[field])) {
      if (required) report(field, "missing", "필수 값이 비어 있습니다.");
      return null;
    }
    const result = normalize(values[field]);
    if (result === null) report(field, "invalid", expected);
    return result;
  }

  const code = read("code", codeText, "고유한 코드 문자열을 입력해 주세요.", true);
  const name = read("name", text, "기관명을 텍스트로 입력해 주세요.", true);
  const type = read("type", value => institutionTypes.find(type => type === text(value)) ?? null,
    "교육지원청, 본청, 직속기관 중 하나를 입력해 주세요.", true);
  const grade = read("grade", value => transferGrades.find(grade => grade === codeText(value)) ?? null,
    "1, 2, 3, 비적용, 미확인 중 하나를 입력해 주세요.") ?? "미확인";
  const defaultVisible = read("defaultVisible", logicalValue, "TRUE 또는 FALSE를 입력해 주세요.", true);
  const latitude = read("latitude", value => coordinate(value, 90), "위도는 -90~90 범위의 숫자여야 합니다.", true);
  const longitude = read("longitude", value => coordinate(value, 180), "경도는 -180~180 범위의 숫자여야 합니다.", true);
  const population = read("population", populationNumber, "주민등록인구는 0 이상의 정수여야 합니다.");
  const referenceDate = read("referenceDate", value => calendarDate(value, sheetJs, date1904),
    "실제 날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
  const source = read("source", text, "데이터 출처를 텍스트로 입력해 주세요.");

  if (population !== null) {
    if (isBlank(values.referenceDate)) report("referenceDate", "missing", "주민등록인구의 통계기준일을 입력해 주세요.");
    if (isBlank(values.source)) report("source", "missing", "주민등록인구의 데이터출처를 입력해 주세요.");
  }

  return {
    code, name, type, grade, defaultVisible,
    displayName: read("displayName", text, "표시명을 텍스트로 입력해 주세요."),
    address: read("address", text, "도로명주소를 텍스트로 입력해 주세요."),
    latitude, longitude,
    district: read("district", text, "관할지역을 텍스트로 입력해 주세요."),
    population,
    website: read("website", websiteUrl, "http:// 또는 https://로 시작하는 홈페이지 주소를 입력해 주세요."),
    referenceDate, source,
    mapEligible: latitude !== null && longitude !== null,
  };
}

// 기관 목록에는 식별 및 표시 설정이 유효한 행을 반환한다. 지도에서는 mapEligible을 확인한다.
// issues에는 엑셀 행 번호와 열 이름을 남겨 제외된 행도 원본에서 찾을 수 있게 한다.
export function parseInstitutions(workbook, sheetJs) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error(`엑셀 파일에 ${sheetName} 시트가 없습니다.`);

  const issues = [];
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  const rows = readRows(sheet);
  const codeCounts = new Map();
  for (const [, values] of rows) {
    const code = codeText(values.code);
    if (code) codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
  }

  const institutions = [];
  for (const [row, values] of rows) {
    const report = (field, code, message) => issues.push({ row, field: fieldLabels[field], code, message });
    const institution = normalizeRow(values, report, sheetJs, date1904);
    const duplicate = (codeCounts.get(institution.code) ?? 0) > 1;
    if (duplicate) report("code", "duplicate", "같은 기관코드가 여러 행에 있습니다. 각 기관에 고유한 코드를 입력해 주세요.");
    if (!duplicate && institution.code !== null && institution.name !== null &&
        institution.type !== null && institution.defaultVisible !== null) {
      institutions.push({ ...institution, row });
    }
  }
  return { institutions, issues, rejectedRows: rows.length - institutions.length };
}

export async function loadInstitutions(url = institutionsUrl) {
  const [sheetJs, response] = await Promise.all([
    import(sheetJsUrl).catch(error => {
      throw new Error("SheetJS CE 0.20.3을 불러오지 못했습니다.", { cause: error });
    }),
    fetch(url, { cache: "no-cache" }).catch(error => {
      throw new Error("기관정보 엑셀 파일에 연결하지 못했습니다.", { cause: error });
    }),
  ]);
  if (!response.ok) throw new Error(`기관정보 엑셀 파일을 불러오지 못했습니다. (HTTP ${response.status})`);

  let workbook;
  try {
    workbook = sheetJs.read(await response.arrayBuffer(), {
      sheets: sheetName,
      cellHTML: false,
      cellText: false,
    });
  } catch (error) {
    throw new Error("기관정보 엑셀 파일을 읽지 못했습니다.", { cause: error });
  }
  return parseInstitutions(workbook, sheetJs);
}
