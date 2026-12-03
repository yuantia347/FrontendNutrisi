const BASE_URL = `http://${window.location.hostname}:8000`;

console.log("Backend API:", BASE_URL);

// ==================================================
// KONVERSI STATUS
// ==================================================

function statusCode(value) {
  if (value === 1 || value === "1" || value === true) {
    return "Aktif";
  }

  if (value === 0 || value === "0" || value === false) {
    return "OFF";
  }

  return value == null ? "OFF" : String(value);
}

// ==================================================
// NORMALISASI DATA LIVLAB
// ==================================================

export function normalizeEvent(event) {
  const m = event?.metrics || {};

  return {
    ...m,

    event_id: event?.event_id,
    timestamp: event?.event_timestamp,
    _time: event?.event_timestamp,

    tds_aktual: m.tds ?? null,
    suhu_air: m.Suhu ?? null,
    ph_aktual: m.PH ?? null,
    tinggi_air: m["Water level"] ?? null,

    fase_pertumbuhan: m.fase_pertumbuhan ?? null,
    setpoint: m.setpoint ?? null,
    error: m.error ?? null,
    output_pid: m.output_pid ?? null,

    status_pompa_a: statusCode(m.status_pompa_a),
    status_pompa_b: statusCode(m.status_pompa_b),
    status_pengaduk: statusCode(m.status_pengaduk),

    durasi_pompa: m.durasi_pompa ?? null,
    kondisi_sistem: m.kondisi_sistem ?? null,

    nama_batch: m.nama_batch ?? null,
    tanggal_tanam: m.tanggal_tanam ?? null,
    umur_tanaman: m.umur_tanaman ?? null,
    status_batch: m["status batch"] ?? null,
    response_time: m.response_time ?? null,
  };
}

// ==================================================
// REQUEST API
// ==================================================

async function getJson(path) {
  const url = `${BASE_URL}${path}`;

  console.log("Request API:", url);

  try {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || result.success === false) {
      throw new Error(
        typeof result.detail === "string"
          ? result.detail
          : `Gagal mengambil data: HTTP ${response.status}`
      );
    }

    return result;
  } catch (error) {
    console.error("Gagal mengambil data:", url, error);
    throw error;
  }
}

// ==================================================
// DATA SENSOR TERBARU
// ==================================================

export async function getLatest() {
  const result = await getJson(
    "/api/latest?limit=1&rounded=false"
  );

  const event = result.data?.items?.[0];

  return event ? normalizeEvent(event) : null;
}

// ==================================================
// HISTORI DATA
// ==================================================

export async function getHistory({
  page = 1,
  pageSize = 100,
  sort = "desc",
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    sort,
  });

  const result = await getJson(`/api/history?${params}`);

  return (result.data?.items || []).map(normalizeEvent);
}

// ==================================================
// HISTORI FORMAT LAMA
// ==================================================

export async function getLegacyHistory() {
  const data = await getHistory({
    pageSize: 1000,
    sort: "asc",
  });

  return {
    status: "success",
    total_data: data.length,
    data,
  };
}

// ==================================================
// DATA GRAFIK
// ==================================================

export async function getSeries(metric) {
  const result = await getJson(
    `/api/series?metric=${encodeURIComponent(metric)}`
  );

  return result.data?.points || [];
}

// ==================================================
// DATA BATCH TANAMAN
// ==================================================

export async function getPlantBatches() {
  const events = await getHistory({
    pageSize: 1000,
  });

  const batches = new Map();

  for (const event of events) {
    const batch = event.nama_batch;

    if (
      batch == null ||
      batch === 0 ||
      batch === "0" ||
      batch === ""
    ) {
      continue;
    }

    const key = String(batch);

    if (!batches.has(key)) {
      batches.set(key, {
        batch: key,
        tanggal_masuk_nft: event.tanggal_tanam || null,
        status: statusCode(event.status_batch),
        umur: event.umur_tanaman,
        fase: event.fase_pertumbuhan,
        setpoint: event.setpoint,
      });
    }
  }

  return [...batches.values()];
}
