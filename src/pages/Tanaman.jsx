import { useEffect, useState } from "react";
import Navbar from "../components/Navbar";

import { getHistory } from "../services/livlabApi";

// Format label batch tanpa menggandakan awalan "Batch".
function getLabelBatch(item) {
  const raw = item?.nama_batch ?? item?.batch;
  if (raw == null || String(raw).trim() === "") return "-";
  const label = String(raw).trim();
  return /^batch\b/i.test(label) ? label : `Batch ${label}`;
}

// Kode LivLab: 0 = aktif, 1 = tidak aktif.
function getStatusTanaman(value) {
  if (value === 0 || value === "0" || value === "Aktif") return "Aktif";
  if (value === 1 || value === "1" || value === "Tidak Aktif") return "Tidak Aktif";
  return "Tidak Diketahui";
}

// Label fase berdasarkan kode dari ESP32/LivLab.
function getLabelFase(value, fallback = "-") {
  const fase = value == null || value === "" ? fallback : value;
  const labels = {
    "0": "Awal Pindah Tanam",
    "1": "Vegetatif",
    "2": "Menjelang Panen",
  };
  return labels[String(fase)] ?? String(fase);
}

// Validasi tanggal LivLab agar nilai 0 tidak menjadi 01/01/1970.
function normalisasiTanggal(value) {
  if (value == null || value === "" || value === 0 || value === "0") return "";
  let date;
  if (/^\d{8}$/.test(String(value))) {
    const s=String(value);
    const y=Number(s.slice(0,4)), m=Number(s.slice(4,6)), d=Number(s.slice(6,8));
    date=new Date(Date.UTC(y,m-1,d));
    if (date.getUTCFullYear()!==y || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) return "";
  } else if (typeof value === "number" || /^\d{10,13}$/.test(String(value))) {
    const angka = Number(value);
    date = new Date(angka < 1e12 ? angka * 1000 : angka);
  } else if (/^\d{4}-\d{2}-\d{2}/.test(String(value))) {
    const [tahun, bulan, hari] = String(value).slice(0, 10).split("-").map(Number);
    date = new Date(Date.UTC(tahun, bulan - 1, hari));
    if (date.getUTCFullYear() !== tahun || date.getUTCMonth() !== bulan - 1 || date.getUTCDate() !== hari) return "";
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(String(value))) {
    const [hari, bulan, tahun] = String(value).split("/").map(Number);
    date = new Date(Date.UTC(tahun, bulan - 1, hari));
    if (date.getUTCFullYear() !== tahun || date.getUTCMonth() !== bulan - 1 || date.getUTCDate() !== hari) return "";
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2000) return "";
  return date.toISOString().slice(0, 10);
}

// Tanggal selesai otomatis 40 hari setelah tanggal mulai.
function getTanggalSelesai(tanggalMulai) {
  const tanggal = normalisasiTanggal(tanggalMulai);
  if (!tanggal) return "";
  const date = new Date(`${tanggal}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 40);
  return date.toISOString().slice(0, 10);
}

// Utamakan umur yang memang dikirim ESP32/LivLab.
function getUmurTanaman(item, calculateAge) {
  const value = item.umur;
  if (value !== null && value !== undefined && String(value).trim() !== "") {
    const angka = Number(value);
    if (Number.isFinite(angka) && angka >= 0) return angka;
  }
  return normalisasiTanggal(item.tanggal_masuk_nft)
    ? calculateAge(item.tanggal_masuk_nft)
    : null;
}

// Komunikasi frontend hanya ke FastAPI, tidak langsung ke ESP32.
async function batchRequest(path, options={}) {
  const response = await fetch(
  `http://${window.location.hostname}:8000/api/esp32${path}`, {
    ...options, headers:{"Content-Type":"application/json",...(options.headers||{})},
  });
  let data={};
  try {data=await response.json();} catch { /* respons non-JSON */ }
  if (!response.ok) throw new Error(data.detail || `HTTP ${response.status}`);
  return data;
}

function Tanaman() {
  // =====================================================
  // STATE
  // =====================================================

  const [batch, setBatch] = useState("");
  const [tanggalMasuk, setTanggalMasuk] = useState("");

  const [batches, setBatches] = useState([]);

  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteToast, setDeleteToast] = useState("");

  useEffect(() => {
    if (!deleteToast) return;
    const timer = setTimeout(() => setDeleteToast(""), 4500);
    return () => clearTimeout(timer);
  }, [deleteToast]);

  useEffect(() => {
    if (!deleteTarget) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => { if (e.key === "Escape" && !deleting) setDeleteTarget(null); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = old; window.removeEventListener("keydown", onKey); };
  }, [deleteTarget, deleting]);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  const [editingBatch, setEditingBatch] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);

  const itemsPerPage = 6;


  // =====================================================
  // HITUNG UMUR TANAMAN
  // =====================================================

  const calculateAge = (tanggal) => {
    const normalized = normalisasiTanggal(tanggal);
    if (!normalized) return null;
    const start = new Date(`${normalized}T00:00:00Z`);
    const today = new Date();
    const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.max(0, Math.floor((todayUTC - start.getTime()) / 86400000) + 1);
  };


  // =====================================================
  // FASE DAN SETPOINT
  // =====================================================

  const getPhase = (age) => {
    if (age <= 14) {
      return {
        phase: "Fase 1",
        setpoint: 800,
        lower: 700,
        upper: 900,
      };
    }

    if (age <= 28) {
      return {
        phase: "Fase 2",
        setpoint: 1000,
        lower: 900,
        upper: 1100,
      };
    }

    return {
      phase: "Fase 3",
      setpoint: 1100,
      lower: 1000,
      upper: 1200,
    };
  };


  // =====================================================
  // FORMAT TANGGAL
  // =====================================================

  const formatDate = (tanggal) => {
    const normalized = normalisasiTanggal(tanggal);
    if (!normalized) return "-";
    const [tahun, bulan, hari] = normalized.split("-");
    return `${hari}/${bulan}/${tahun}`;
  };


  // =====================================================
  // LOAD DATA
  // =====================================================

  const loadBatches = async () => {
    try {
      const events = await getHistory({ page: 1, pageSize: 1000, sort: "desc" });
      const unique = new Map();
      for (const event of events) {
        const name = event.nama_batch;
        if (name == null || String(name).trim() === "" || String(name) === "0") continue;
        const key = String(name);
        const tanggalValid = normalisasiTanggal(event.tanggal_tanam);
        if (!unique.has(key)) {
          unique.set(key, {
            batch: key,
            tanggal_masuk_nft: tanggalValid,
            umur: event.umur_tanaman ?? null,
            fase: event.fase_pertumbuhan ?? null,
            setpoint: event.setpoint ?? null,
            status: event.status_batch == null ? "-" : String(event.status_batch),
          });
        } else {
          // Jika event terbaru belum punya tanggal, cari tanggal valid
          // dari histori batch yang sama tanpa menimpa status terbaru.
          const existing = unique.get(key);
          if (!existing.tanggal_masuk_nft && tanggalValid) {
            existing.tanggal_masuk_nft = tanggalValid;
          }
          if (existing.umur == null && event.umur_tanaman != null) {
            existing.umur = event.umur_tanaman;
          }
        }
      }
      // Tambahkan konfigurasi ESP32 langsung: terlihat bahkan sebelum telemetri pertama.
      // Histori LivLab tetap ditampilkan, termasuk batch yang sudah selesai.
      try {
        const live = await batchRequest("/status");
        if (live.batch_configured && Number(live.batch_number) > 0) {
          const key=String(live.batch_number);
          const previous=unique.get(key) || {};
          unique.set(key, {
            ...previous, batch:key,
            tanggal_masuk_nft:normalisasiTanggal(live.planting_date) || previous.tanggal_masuk_nft || "",
            umur:live.umur_tanaman ?? previous.umur ?? null,
            fase:live.phase,
            setpoint:live.setpoint,
            status:live.batch_active ? "0" : "1",
            currentESP32:true,
          });
        }
      } catch (e) { console.warn("Status ESP32 belum tersedia:",e.message); }
      setBatches([...unique.values()]);
    } catch (error) {
      console.error("Gagal mengambil data batch LivLab:", error);
      setMessage(`Gagal mengambil data LivLab: ${error.message}`);
      setMessageType("error");
    }
  };


  // =====================================================
  // LOAD SAAT HALAMAN DIBUKA
  // =====================================================

  useEffect(() => {
    loadBatches();
  }, []);


  // =====================================================
  // TAMBAH / SIMPAN
  // =====================================================

  const handleAddBatch = async () => {
    const number=Number(batch);
    if (!Number.isSafeInteger(number) || number < 1 || number > 999999 || !normalisasiTanggal(tanggalMasuk)) {
      setMessage("Isi nomor batch (1–999999) dan tanggal mulai yang valid.");
      setMessageType("error"); return;
    }
    // Fase awal = 0; edit batch mempertahankan fase terakhir jika ada.
    const existing=batches.find((b)=>String(b.batch)===String(editingBatch));
    const fase=editingBatch ? Number(existing?.fase ?? 0) : 0;
    if (!window.confirm(`Konfigurasi Batch ${number} pada ESP32? Dosing akan dihentikan dan harus diaktifkan ulang secara lokal.`)) return;
    setLoading(true);
    try {
      await batchRequest("/batch", {
        method:editingBatch ? "PUT" : "POST",
        body:JSON.stringify({batch:number,tanggal_tanam:tanggalMasuk,fase}),
      });
      setMessage(`Batch ${number} berhasil dikonfigurasi di ESP32. Pompa tetap OFF sampai START lokal.`);
      setMessageType("success");
      setEditingBatch(null);setBatch("");setTanggalMasuk("");
      await loadBatches();
    } catch(e) {setMessage(e.message);setMessageType("error");}
    finally {setLoading(false);}
  };


  // =====================================================
  // EDIT
  // =====================================================

  const handleEdit = (item) => {
    setEditingBatch(
      item.batch
    );

    setBatch(
      item.batch
    );

    setTanggalMasuk(
      item.tanggal_masuk_nft
    );

    setMessage("");
    setMessageType("");

    window.scrollTo({
      top: 70,
      behavior: "smooth",
    });
  };


  // =====================================================
  // BATAL EDIT
  // =====================================================

  const handleCancelEdit = () => {
    setEditingBatch(null);

    setBatch("");

    setTanggalMasuk("");

    setMessage("");

    setMessageType("");
  };


  // =====================================================
  // HAPUS
  // =====================================================

  const handleDelete = (item) => {
    setDeleteError("");
    setDeleteTarget(item);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const item = deleteTarget;
    setDeleting(true);
    setDeleteError("");
    try {
      await batchRequest(`/batch/${encodeURIComponent(item.batch)}`, {method:"DELETE"});
      setDeleteTarget(null);
      setDeleteToast(`Konfigurasi ${getLabelBatch(item)} berhasil dihapus.`);
      setMessage(`Konfigurasi Batch ${item.batch} berhasil dihapus dari ESP32. Histori tetap tersimpan di LivLab.`);
      setMessageType("success");
      await loadBatches();
    } catch (e) {
      setDeleteError(e.message);
    } finally { setDeleting(false); }
  };


  // =====================================================
  // DETAIL
  // =====================================================

  const handleDetail = (item) => {
    const age = getUmurTanaman(item, calculateAge);

    const phaseData =
      getPhase(age ?? 0);

    window.alert(
      `DETAIL TANAMAN\n\n` +
      `Batch: ${getLabelBatch(item)}\n` +
      `Tanggal Tanam: ${formatDate(
        item.tanggal_masuk_nft
      )}\n` +
      `Tanggal Selesai: ${formatDate(getTanggalSelesai(item.tanggal_masuk_nft))}\n` +
      `Umur Tanaman: ${age == null ? "-" : `${age} hari`}\n` +
      `Fase: ${getLabelFase(item.fase, phaseData.phase)}\n` +
      `Setpoint: ${item.setpoint ?? phaseData.setpoint} ppm\n` +
      `Batas TDS: ${phaseData.lower} - ${phaseData.upper} ppm\n` +
      `Status: ${
        getStatusTanaman(item.status)
      }`
    );
  };


  // =====================================================
  // PAGINATION
  // =====================================================

  const totalPages =
    Math.max(
      1,
      Math.ceil(
        batches.length /
          itemsPerPage
      )
    );

  const startIndex =
    (currentPage - 1) *
    itemsPerPage;

  const currentBatches =
    batches.slice(
      startIndex,
      startIndex +
        itemsPerPage
    );


  const goPrevious = () => {
    if (currentPage > 1) {
      setCurrentPage(
        currentPage - 1
      );
    }
  };


  const goNext = () => {
    if (
      currentPage <
      totalPages
    ) {
      setCurrentPage(
        currentPage + 1
      );
    }
  };


  // =====================================================
  // RETURN
  // =====================================================

  return (
    <>
      <Navbar />

      <main className="container tanaman-page">

        {/* =================================================
            TAMBAH BATCH
        ================================================= */}

        <section className={`add-section ${editingBatch ? "is-editing" : ""}`}>

          <div className="form-heading">
            <div className="section-label">
              {editingBatch ? "Edit Batch" : "Tambah Batch"}
            </div>
            <p className="form-description">{editingBatch ? `Perbarui informasi Batch ${editingBatch}.` : "Masukkan nomor batch dan tanggal mulai penanaman."}</p>
          </div>

          <div className="form-batch">

            {/* NAMA */}

            <div className="input-group">

              <label>
                Batch
              </label>

              <input
                type="number"
                min="1"
                step="1"
                placeholder="1"
                value={batch}
                onChange={(e) =>
                  setBatch(
                    /^\d*$/.test(e.target.value) ? e.target.value : batch
                  )
                }
              />

            </div>


            {/* TANGGAL */}

            <div className="input-group">

              <label>
                Tanggal Mulai
              </label>

              <input
                type="date"
                value={tanggalMasuk}
                onChange={(e) =>
                  setTanggalMasuk(
                    e.target.value
                  )
                }
              />

            </div>


            {/* TANGGAL SELESAI (OTOMATIS) */}

            <div className="input-group">

              <label>
                Tanggal Selesai
              </label>

              <input
                type="date"
                value={getTanggalSelesai(tanggalMasuk)}
                readOnly
              />

            </div>


            {/* TOMBOL AKSI */}
            <div className="form-actions">
              <button
                type="button"
                className={editingBatch ? "btn-save" : "btn-add"}
                onClick={handleAddBatch}
                disabled={loading}
              >
                {loading ? "Menyimpan..." : editingBatch ? "Simpan Perubahan" : "+ Tambah Batch"}
              </button>

              {editingBatch && (
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={handleCancelEdit}
                  disabled={loading}
                >
                  Batal
                </button>
              )}
            </div>

          </div>


          {/* PESAN */}

          {message && (
            <div
              className={
                `message ${
                  messageType ===
                  "success"
                    ? "message-success"
                    : "message-error"
                }`
              }
            >
              {message}
            </div>
          )}

        </section>


        {/* =================================================
            TABLE
        ================================================= */}

        <section className="table-card">

          <div className="table-wrapper">

            <table role="table">

              <thead role="rowgroup">

                <tr role="row">

                  <th role="columnheader" className="col-no">
                    No
                  </th>

                  <th role="columnheader" className="col-batch">
                    Batch
                  </th>

                  <th role="columnheader" className="col-date">
                    Tanggal Tanam
                  </th>

                  <th role="columnheader" className="col-date">
                    Tanggal Selesai
                  </th>

                  <th role="columnheader" className="col-age">
                    Umur
                  </th>

                  <th role="columnheader" className="col-phase">
                    Fase
                  </th>

                  <th role="columnheader" className="col-setpoint">
                    Setpoint
                  </th>

                  <th role="columnheader" className="col-status">
                    Status
                  </th>

                  <th role="columnheader" className="col-action">
                    Aksi
                  </th>

                </tr>

              </thead>


              <tbody role="rowgroup">

                {batches.length ===
                0 ? (

                  <tr role="row">

                    <td role="cell"
                      colSpan="9"
                      className="empty-data"
                    >
                      Belum ada data tanaman
                    </td>

                  </tr>

                ) : (

                  currentBatches.map(
                    (item, index) => {

                      const age = getUmurTanaman(item, calculateAge);

                      const phaseData =
                        getPhase(age ?? 0);

                      return (
                        <tr role="row"
                          key={
                            `${getLabelBatch(item)}-${index}`
                          }
                        >

                          <td role="cell">
                            {
                              startIndex +
                              index +
                              1
                            }
                          </td>


                          <td role="cell" className="batch-name">
                            {getLabelBatch(item)}
                          </td>


                          <td role="cell">
                            {formatDate(
                              item.tanggal_masuk_nft
                            )}
                          </td>


                          <td role="cell">
                            {formatDate(getTanggalSelesai(item.tanggal_masuk_nft))}
                          </td>


                          <td role="cell">
                            {age == null ? "-" : `${age} hari`}
                          </td>


                          <td role="cell">
                            {
                              getLabelFase(item.fase, phaseData.phase)
                            }
                          </td>


                          <td role="cell">
                            {
                              item.setpoint ?? phaseData.setpoint
                            }{" "}
                            ppm
                          </td>


                          <td role="cell">

                            <span
                              className={`status ${
                                getStatusTanaman(item.status) === "Aktif"
                                  ? "status-active"
                                  : "status-off"
                              }`}
                            >
                              {getStatusTanaman(item.status)}
                            </span>

                          </td>


                          {/* AKSI */}

                          <td role="cell">

                            <div className="action-buttons">

                              <button
                                className="btn-edit"
                                onClick={() =>
                                  handleEdit(
                                    item
                                  )
                                }
                              >
                                Edit
                              </button>


                              <button
                                className="btn-delete"
                                onClick={() =>
                                  handleDelete(
                                    item
                                  )
                                }
                                disabled={
                                  deleting
                                }
                              >
                                Hapus
                              </button>


                              <button
                                className="btn-detail"
                                onClick={() =>
                                  handleDetail(
                                    item
                                  )
                                }
                              >
                                Detail
                              </button>

                            </div>

                          </td>

                        </tr>
                      );
                    }
                  )

                )}

              </tbody>

            </table>

          </div>


          {/* =================================================
              PAGINATION
          ================================================= */}

          <div className="pagination">

            <button
              className={
                `page-button previous ${
                  currentPage === 1
                    ? "disabled"
                    : ""
                }`
              }
              onClick={
                goPrevious
              }
              disabled={
                currentPage === 1
              }
            >
              Sebelumnya
            </button>


            <span className="page-number">

              {currentPage}

              <span>
                /
              </span>

              {totalPages}

            </span>


            <button
              className={
                `page-button next ${
                  currentPage ===
                  totalPages
                    ? "disabled"
                    : ""
                }`
              }
              onClick={
                goNext
              }
              disabled={
                currentPage ===
                totalPages
              }
            >
              Selanjutnya
            </button>

          </div>

        </section>

      </main>
      {deleteTarget && (
        <div className="batch-delete-overlay" onClick={() => !deleting && setDeleteTarget(null)}>
          <section className="batch-delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description" onClick={e => e.stopPropagation()}>
            <button type="button" className="batch-delete-close" aria-label="Tutup" disabled={deleting} onClick={() => setDeleteTarget(null)}>×</button>
            <div className="batch-delete-halo"><div className="batch-delete-icon">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>
            </div></div>
            <h2 id="delete-title">Hapus batch ini?</h2>
            <p id="delete-description">Konfigurasi batch di ESP32 akan dihapus dan dosing dihentikan. Histori LivLab tetap tersimpan.</p>
            <div className="batch-delete-summary"><div className="batch-delete-plant"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22v-9M12 15C4 15 3 9 3 5c6 0 9 3 9 8M12 13c0-6 4-9 9-9 0 6-3 10-9 10"/></svg></div><div><strong>{getLabelBatch(deleteTarget)}</strong><small>Informasi Tanaman · {formatDate(deleteTarget.tanggal_masuk_nft)}</small></div></div>
            {deleteError && <p className="batch-delete-error" role="alert">{deleteError}</p>}
            <div className="batch-delete-actions">
              <button type="button" autoFocus disabled={deleting} onClick={() => setDeleteTarget(null)}>Batal</button>
              <button type="button" disabled={deleting} onClick={confirmDelete}>{deleting ? "Menghapus..." : "Hapus Batch"}</button>
            </div>
          </section>
        </div>
      )}
      {deleteToast && <div className="batch-delete-toast" role="status"><span>✓</span><div><strong>Berhasil dihapus</strong><small>{deleteToast} Histori tetap tersimpan.</small></div><button type="button" aria-label="Tutup notifikasi" onClick={() => setDeleteToast("")}>×</button></div>}



      {/* =====================================================
          CSS
      ===================================================== */}

      <style>{`

        * {
          box-sizing: border-box;
        }


        body {
          margin: 0;
          padding: 0;

          font-family:
            "Poppins",
            Arial,
            sans-serif;

          background:
            #dfeae2;
        }


        /* =================================================
           HALAMAN
        ================================================= */

        .container {

          width: 100%;

          min-height: 100vh;

          padding:
            95px 28px 45px;

          background:
            #dfeae2;
        }


        /* =================================================
           FORM SECTION
        ================================================= */

        .add-section {

          width: 100%;

          margin:
            0 0 28px;

          padding: 0;
        }


        .section-label {

          margin:
            0 0 12px 4px;

          color:
            #263b35;

          font-size:
            15px;

          font-weight:
            500;
        }


        .form-batch {

          display: flex;

          align-items:
            flex-end;

          gap:
            10px;

          margin-left: 0;
        }


        /* =================================================
           INPUT
        ================================================= */

        .input-group {

          display: flex;

          flex-direction:
            column;

          gap: 6px;
        }


        .input-group label {

          padding-left:
            8px;

          color:
            #7e8d85;

          font-size:
            12px;
        }


        .input-group input {

          width:
            145px;

          height:
            40px;

          padding:
            0 12px;

          border:
            none;

          outline:
            none;

          border-radius:
            10px;

          background:
            #ffffff;

          color:
            #35413c;

          font-family:
            inherit;

          font-size:
            12px;

          box-shadow:
            0 1px 3px
            rgba(
              0,
              0,
              0,
              0.04
            );
        }


        .input-group input:focus {

          box-shadow:
            0 0 0 2px
            rgba(
              78,
              157,
              103,
              0.18
            );
        }


        /* =================================================
           BUTTON FORM
        ================================================= */

        .btn-add,
        .btn-save,
        .btn-cancel {

          height:
            40px;

          min-width:
            105px;

          padding:
            0 20px;

          border:
            none;

          border-radius:
            10px;

          font-family:
            inherit;

          font-size:
            12px;

          font-weight:
            500;

          cursor:
            pointer;

          transition:
            all 0.2s ease;
        }


        .btn-add {

          background:
            #3e985c;

          color:
            #ffffff;
        }


        .btn-save {

          background:
            #4c9d66;

          color:
            #ffffff;
        }


        .btn-cancel {

          min-width:
            75px;

          background:
            #c4c9c6;

          color:
            #ffffff;
        }


        .btn-add:hover,
        .btn-save:hover {

          background:
            #34834f;

          transform:
            translateY(-1px);
        }


        .btn-cancel:hover {

          background:
            #aeb3b0;
        }


        /* =================================================
           MESSAGE
        ================================================= */

        .message {

          margin:
            9px 0 0 5px;

          font-size:
            12px;
        }


        .message-success {

          color:
            #3f9459;
        }


        .message-error {

          color:
            #df5b5b;
        }


        /* =================================================
           TABLE CARD
        ================================================= */

        .table-card {

          width:
            100%;

          max-width:
            none;

          min-height:
            390px;

          margin:
            0;

          padding:
            18px 18px 24px;

          background:
            #ffffff;

          border-radius:
            22px;

          box-shadow:
            0 4px 8px
            rgba(
              0,
              0,
              0,
              0.15
            );
        }


        /* =================================================
           TABLE WRAPPER
        ================================================= */

        .table-wrapper {

          width:
            100%;

          overflow:
            hidden;

          border:
            1px solid
            #d6d8d7;

          border-radius:
            21px;

          background:
            #ffffff;
        }


        /* =================================================
           TABLE
        ================================================= */

        table {

          width:
            100%;

          border-collapse:
            separate;

          border-spacing:
            0;

          table-layout:
            fixed;

          font-size:
            12px;

          color:
            #3c4541;
        }


        /* =================================================
           HEADER
        ================================================= */

        thead th {

          height:
            42px;

          padding:
            8px 10px;

          background:
            #eeeeed;

          border-bottom:
            1px solid
            #d5d6d5;

          color:
            #303632;

          font-size:
            11px;

          font-weight:
            500;

          text-align:
            center;
        }


        thead th:first-child {
          border-top-left-radius:
            20px;
        }


        thead th:last-child {
          border-top-right-radius:
            20px;
        }


        /* =================================================
           LEBAR KOLOM
        ================================================= */

        .col-no {
          width: 7%;
        }

        .col-batch {
          width: 12%;
        }

        .col-date {
          width: 15%;
        }

        .col-age {
          width: 10%;
        }

        .col-phase {
          width: 11%;
        }

        .col-setpoint {
          width: 12%;
        }

        .col-status {
          width: 9%;
        }

        .col-action {
          width: 24%;
        }


        /* =================================================
           BODY TABLE
        ================================================= */

        tbody td {

          height:
            48px;

          padding:
            8px 10px;

          border-bottom:
            1px solid
            #e0e1e0;

          border-right:
            1px solid
            #e0e1e0;

          color:
            #3e4642;

          font-size:
            11px;

          text-align:
            center;

          white-space:
            nowrap;
        }


        tbody td:last-child {
          border-right:
            none;
        }


        tbody tr:last-child td {
          border-bottom:
            none;
        }


        tbody tr:hover {
          background:
            #fafcfb;
        }


        .batch-name {

          color:
            #29332f;

          font-weight:
            500;
        }


        /* =================================================
           STATUS
        ================================================= */

        .status {
          display: inline-block;
          padding: 7px 14px;
          border-radius: 16px;
          font-size: 11px;
          font-weight: 500;
          text-align: center;
        }

        .status-active {
          background: #3e985c;
          color: #ffffff;
        }

        .status-off {
          background: #d95353;
          color: #d1d5d3;
        }


        /* =================================================
           AKSI
        ================================================= */

        .action-buttons {

          width:
            100%;

          display:
            flex;

          align-items:
            center;

          justify-content:
            center;

          gap:
            8px;
        }


        .action-buttons button {

          width:
            72px;

          height:
            30px;

          padding:
            0;

          border:
            none;

          outline:
            none;

          border-radius:
            16px;

          font-family:
            inherit;

          font-size:
            10px;

          font-weight:
            500;

          color:
            #ffffff;

          cursor:
            pointer;

          transition:
            all 0.2s ease;
        }


        /* EDIT */

        .btn-edit {

          background:
            #4b9b61;
        }


        .btn-edit:hover {

          background:
            #398650;

          transform:
            translateY(-1px);
        }


        /* HAPUS */

        .btn-delete {

          background:
            #aa3e3e;
        }


        .btn-delete:hover {

          background:
            #913333;

          transform:
            translateY(-1px);
        }


        .btn-delete:disabled {

          opacity:
            0.5;

          cursor:
            not-allowed;

          transform:
            none;
        }


        /* DETAIL */

        .btn-detail {

          background:
            #bcbebe;
        }


        .btn-detail:hover {

          background:
            #a7aaa8;

          transform:
            translateY(-1px);
        }


        /* =================================================
           EMPTY
        ================================================= */

        .empty-data {

          height:
            250px;

          color:
            #8a9690;

          font-size:
            12px;

          text-align:
            center;
        }


        /* =================================================
           PAGINATION
        ================================================= */

        .pagination {

          display:
            flex;

          align-items:
            center;

          justify-content:
            center;

          gap:
            10px;

          margin-top:
            15px;
        }


        .page-button {

          height:
            38px;

          min-width:
            105px;

          padding:
            0 18px;

          border:
            none;

          border-radius:
            16px;

          font-family:
            inherit;

          font-size:
            10px;

          font-weight:
            500;

          cursor:
            pointer;

          transition:
            all 0.2s ease;
        }


        .page-button.previous {

          background:
            #acd4b8;

          color:
            #ffffff;
        }


        .page-button.next {

          background:
            #55a871;

          color:
            #ffffff;
        }


        .page-button:hover:not(
          .disabled
        ) {

          transform:
            translateY(-1px);
        }


        .page-button.disabled {

          opacity:
            0.65;

          cursor:
            not-allowed;
        }


        .page-number {

          min-width:
            35px;

          color:
            #303936;

          font-size:
            15px;

          text-align:
            center;
        }


        .page-number span {

          margin:
            0 4px;

          color:
            #555e59;
        }


        /* =================================================
           RESPONSIVE
        ================================================= */

        @media (max-width: 1100px) {

          .container {

            padding-left:
              20px;

            padding-right:
              20px;
          }


          .table-wrapper {

            overflow-x:
              auto;
          }


          table {

            min-width:
              1050px;
          }
        }


        @media (max-width: 700px) {

          .container {

            padding:
              95px 15px 30px;
          }


          .form-batch {

            flex-wrap:
              wrap;
          }


          .table-card {

            padding:
              12px;

            border-radius:
              18px;
          }
        }


        @media (max-width: 500px) {

          .form-batch {

            flex-direction:
              column;

            align-items:
              stretch;
          }


          .input-group input {

            width:
              100%;
          }


          .btn-add,
          .btn-save,
          .btn-cancel {

            width:
              100%;
          }
        }

      
        /* Mobile: form dan kartu batch, tanpa mengubah desktop */
        @media (max-width: 768px) {
          .tanaman-page.container {
            width: 100%;
            min-width: 0;
            max-width: 100%;
            min-height: 0;
            margin: 0;
            padding: 12px 12px 28px;
          }
          .tanaman-page .add-section {
            background: #f5f9f6;
            border-radius: 16px;
            padding: 16px;
            margin: 0 0 18px;
          }
          .tanaman-page .section-label {
            margin: 0 0 14px;
            font-size: 16px;
            font-weight: 600;
          }
          .tanaman-page .form-batch {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 12px;
            margin: 0;
          }
          .tanaman-page .input-group { min-width: 0; width: 100%; }
          .tanaman-page .input-group label { padding-left: 0; color: #52685c; }
          .tanaman-page .input-group input {
            display: block;
            width: 100%;
            min-width: 0;
            max-width: 100%;
            height: 46px;
            font-size: 16px;
            border: 1px solid #dce5df;
            box-sizing: border-box;
          }
          .tanaman-page input[readonly] { background: #eaf0ec; }
          .tanaman-page .btn-add,
          .tanaman-page .btn-save,
          .tanaman-page .btn-cancel {
            width: 100%; height: 44px; font-size: 13px; margin: 0;
          }
          .tanaman-page .message { overflow-wrap: anywhere; margin: 12px 0 0; }
          .tanaman-page .table-card {
            width: 100%; min-width: 0; min-height: 0;
            padding: 0; margin: 0; background: transparent;
            box-shadow: none; border: 0;
          }
          .tanaman-page .table-wrapper {
            width: 100%; min-width: 0; overflow: visible;
            border: 0; border-radius: 0; background: transparent;
          }
          .tanaman-page table,
          .tanaman-page tbody {
            display: block; width: 100%; min-width: 0; max-width: 100%;
          }
          .tanaman-page thead {
            position: absolute; width: 1px; height: 1px;
            overflow: hidden; clip-path: inset(50%);
          }
          .tanaman-page tbody tr {
            display: grid; grid-template-columns: minmax(0, 1fr);
            padding: 14px; margin: 0 0 12px;
            background: #fff; border-radius: 16px;
            box-shadow: 0 3px 9px rgba(0,0,0,.07);
          }
          .tanaman-page tbody td {
            display: flex; justify-content: space-between; align-items: center;
            gap: 12px; width: 100%; min-width: 0; height: auto;
            padding: 9px 0; border: 0; border-bottom: 1px solid #edf1ee;
            text-align: right; white-space: normal; overflow-wrap: anywhere;
            font-size: 12px;
          }
          .tanaman-page tbody td::before {
            flex: 0 0 42%; text-align: left; color: #64766b; font-weight: 500;
          }
          .tanaman-page tbody td:nth-child(1):not(.empty-data) { display: none; }
          .tanaman-page tbody td:nth-child(2) {
            font-size: 16px; font-weight: 600; color: #356b4b;
            justify-content: flex-start; padding-top: 0;
          }
          .tanaman-page tbody td:nth-child(3)::before { content: 'Tanggal Tanam'; }
          .tanaman-page tbody td:nth-child(4)::before { content: 'Tanggal Selesai'; }
          .tanaman-page tbody td:nth-child(5)::before { content: 'Umur'; }
          .tanaman-page tbody td:nth-child(6)::before { content: 'Fase'; }
          .tanaman-page tbody td:nth-child(7)::before { content: 'Setpoint'; }
          .tanaman-page tbody td:nth-child(8)::before { content: 'Status'; }
          .tanaman-page tbody td:nth-child(9) { padding: 12px 0 0; border: 0; }
          .tanaman-page .status { padding: 6px 10px; white-space: normal; }
          .tanaman-page .action-buttons {
            display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px;
          }
          .tanaman-page .action-buttons button {
            width: 100%; min-width: 0; height: 44px; font-size: 12px; border-radius: 10px;
          }
          .tanaman-page tbody td.empty-data {
            display: flex; justify-content: center; min-height: 100px; border: 0;
          }
          .tanaman-page .pagination { gap: 8px; margin: 16px 0 0; }
          .tanaman-page .page-button {
            flex: 1; min-width: 0; padding: 0 8px; height: 44px; font-size: 11px;
          }
          .tanaman-page .page-number { flex-shrink: 0; font-size: 13px; }
        }


        /* Kelompok tombol form pada desktop */
        .tanaman-page .form-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        /* Perapian khusus form Tambah/Edit pada HP */
        @media (max-width: 768px) {
          .tanaman-page .add-section {
            width: 100%;
            padding: 18px 16px;
            margin: 0 0 18px;
            background: #ffffff;
            border: 1px solid #e4ece6;
            border-radius: 18px;
            box-shadow: 0 4px 14px rgba(38, 59, 53, 0.07);
          }

          .tanaman-page .form-heading {
            margin-bottom: 18px;
          }

          .tanaman-page .section-label {
            margin: 0 0 5px;
            color: #263b35;
            font-size: 17px;
            line-height: 1.35;
            font-weight: 650;
          }

          .tanaman-page .form-description {
            margin: 0;
            color: #7b8980;
            font-size: 12px;
            line-height: 1.5;
          }

          .tanaman-page .form-batch {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
            width: 100%;
            margin: 0;
          }

          .tanaman-page .input-group {
            display: flex;
            flex-direction: column;
            gap: 7px;
            width: 100%;
            min-width: 0;
          }

          .tanaman-page .input-group label {
            padding: 0;
            color: #52685c;
            font-size: 12px;
            line-height: 1.4;
            font-weight: 600;
          }

          .tanaman-page .input-group input {
            display: block;
            width: 100%;
            min-width: 0;
            max-width: 100%;
            height: 48px;
            padding: 0 13px;
            border: 1px solid #dce5df;
            border-radius: 10px;
            background: #fbfdfb;
            color: #35413c;
            font-family: inherit;
            font-size: 16px;
            box-sizing: border-box;
            -webkit-appearance: none;
            appearance: none;
          }

          /* Posisi teks pada input tanggal agar sejajar vertikal di HP */
          .tanaman-page .input-group input[type="date"] {
            display: block;
            height: 48px;
            min-height: 48px;
            padding-top: 0;
            padding-bottom: 0;
            line-height: normal;
            vertical-align: middle;
          }

          .tanaman-page .input-group input[type="date"]::-webkit-date-and-time-value {
            display: flex;
            align-items: center;
            height: 100%;
            min-height: 1.4em;
            line-height: normal;
            margin: 0;
            text-align: left;
          }

          .tanaman-page .input-group input[type="date"]::-webkit-datetime-edit {
            display: flex;
            align-items: center;
            padding: 0;
            line-height: normal;
          }

          .tanaman-page .input-group input[type="date"]::-webkit-calendar-picker-indicator {
            margin: 0;
          }

          .tanaman-page .input-group input:focus {
            border-color: #55a871;
            outline: none;
            box-shadow: 0 0 0 3px rgba(78, 157, 103, .12);
          }

          .tanaman-page .input-group input[readonly] {
            background: #edf3ef;
            color: #718078;
          }

          .tanaman-page .form-actions {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: 9px;
            width: 100%;
            margin-top: 3px;
          }

          .tanaman-page .form-actions button {
            width: 100%;
            min-width: 0;
            min-height: 47px;
            height: auto;
            padding: 11px 14px;
            margin: 0;
            border-radius: 10px;
            font-family: inherit;
            font-size: 13px;
            font-weight: 600;
            white-space: normal;
          }

          .tanaman-page .form-actions .btn-add,
          .tanaman-page .form-actions .btn-save {
            background: #398653;
            color: #ffffff;
          }

          .tanaman-page .form-actions .btn-cancel {
            background: #edf2ee;
            color: #52645a;
          }

          .tanaman-page .message {
            margin: 13px 0 0;
            padding: 10px 12px;
            border-radius: 9px;
            background: #f2f7f3;
            font-size: 12px;
            line-height: 1.55;
            overflow-wrap: anywhere;
          }

          .tanaman-page .message-error {
            background: #fff3f2;
          }
        }

        @media (max-width: 380px) {
          .tanaman-page .add-section { padding: 15px 13px; }
          .tanaman-page .form-batch { gap: 12px; }
          .tanaman-page .input-group input { height: 46px; }
        }

        .batch-delete-overlay { position: fixed; inset: 0; z-index: 10000; background: rgba(24,40,31,.48); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center; padding: 18px; }
        .batch-delete-modal { position: relative; width: 100%; max-width: 410px; max-height: 90vh; overflow-y: auto; background: #fff; border-radius: 26px; padding: 30px 24px 24px; box-shadow: 0 24px 80px rgba(20,40,30,.24); text-align: center; animation: batchModalIn .2s ease-out; }
        @keyframes batchModalIn { from { opacity: 0; transform: translateY(10px) scale(.97); } to { opacity: 1; transform: none; } }
        .batch-delete-close { position: absolute; top: 12px; right: 12px; border: 0; border-radius: 50%; width: 32px; height: 32px; background: #f2f5f3; color: #77837b; font-size: 23px; cursor: pointer; }
        .batch-delete-halo { width: 88px; height: 88px; border-radius: 50%; background: #fff1f1; display: grid; place-items: center; margin: 0 auto 18px; }
        .batch-delete-icon { width: 64px; height: 64px; border-radius: 50%; background: #ffe0e0; color: #d94b4b; display: grid; place-items: center; }
        .batch-delete-modal h2 { font-size: 22px; color: #26332f; margin: 0 0 10px; }
        .batch-delete-modal p { font-size: 13px; line-height: 1.65; color: #718078; margin: 0 0 18px; }
        .batch-delete-summary { display: flex; align-items: center; gap: 12px; text-align: left; background: #f3f7f4; border: 1px solid #e5ede7; border-radius: 14px; padding: 12px; margin-bottom: 22px; }
        .batch-delete-plant { flex-shrink: 0; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 12px; background: #e1eee4; color: #4c9165; }
        .batch-delete-summary strong, .batch-delete-summary small, .batch-delete-toast small { display: block; overflow-wrap: anywhere; }
        .batch-delete-summary strong { color: #26332f; font-size: 14px; }
        .batch-delete-summary small { color: #77857d; font-size: 11px; margin-top: 4px; }
        .batch-delete-actions { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; }
        .batch-delete-actions button { min-height: 46px; border-radius: 12px; border: 1px solid #dce5df; background: white; color: #52645a; font: 500 13px inherit; font-family: inherit; font-size: 13px; font-weight: 500; cursor: pointer; }
        .batch-delete-actions button:last-child { background: #d94b4b; color: white; border-color: #d94b4b; }
        .batch-delete-actions button:last-child:hover:not(:disabled) { background: #bd3838; }
        .batch-delete-modal button:disabled { opacity: .55; cursor: wait; }
        .batch-delete-modal .batch-delete-error { color: #b83232; background: #fff1f1; padding: 10px; border-radius: 10px; overflow-wrap: anywhere; }
        .batch-delete-toast { position: fixed; z-index: 10001; right: 18px; bottom: 24px; width: min(390px, calc(100% - 36px)); background: white; border: 1px solid #dce9df; border-radius: 16px; box-shadow: 0 8px 30px #26332f26; padding: 15px; display: flex; align-items: center; gap: 12px; color: #26332f; animation: batchModalIn .2s ease-out; }
        .batch-delete-toast > span { flex-shrink: 0; background: #e1f2e5; color: #399653; border-radius: 50%; width: 36px; height: 36px; display: grid; place-items: center; }
        .batch-delete-toast strong { font-size: 14px; }
        .batch-delete-toast small { font-size: 11px; color: #718078; }
        .batch-delete-toast button { margin-left: auto; border: 0; background: transparent; color: #77837b; font-size: 22px; cursor: pointer; }
        @media (prefers-reduced-motion: reduce) { .batch-delete-modal, .batch-delete-toast { animation: none; } }
      `}</style>
    </>
  );
}

export default Tanaman;