"""
Tes agents.py tanpa internet dan tanpa API key. Jalankan dari folder backend:
    python -m unittest test_agents -v
Gemini diganti "naskah" berisi panggilan tool yang sudah ditentukan.
"""
import os
import tempfile
import unittest
import uuid
from unittest import mock

from google.genai import errors, types

import agents

TOMAT = {"commodity_name": "Tomat", "stock_kg": 60.0, "cost_price_per_kg": 11500, "current_price_per_kg": 17200,
         "shelf_life_days": 3, "freshness_score": 0.82}
WARUNG = {"business_name": "Warung Padang", "category": "Warung", "preferred_commodities": "Tomat", "min_order_kg": 5.0,
          "price_sensitivity": "HIGH"}
SWALAYAN = {"business_name": "Swalayan Segar", "category": "Minimarket", "preferred_commodities": "Kentang,Tomat",
            "min_order_kg": 40.0, "price_sensitivity": "MEDIUM"}
PESAN = "Halo, ada tomat {jumlah} seharga {harga}, total {total}. Berminat?"


def gangguan(kode):
    return errors.APIError(kode, {"error": {"code": kode, "message": "rahasia", "status": "X"}})


class GeminiPalsu:
    """Tiap langkah naskah = daftar (nama_tool, argumen) yang 'dipilih' Gemini."""

    def __init__(self, *naskah):
        self.naskah, self.diterima, self.model = list(naskah), [], []
        self.models = self

    def generate_content(self, model, contents, config):
        self.diterima.append(list(contents))
        self.model.append(model)
        langkah = self.naskah.pop(0)
        if isinstance(langkah, Exception):
            raise langkah
        parts = [types.Part(function_call=types.FunctionCall(id=str(i), name=n, args=a), thought_signature=b"ttd")
                 for i, (n, a) in enumerate(langkah)]
        return types.GenerateContentResponse(
            candidates=[types.Candidate(content=types.Content(role="model", parts=parts))])

    def error_terkirim(self):
        return [p.function_response.response["error"] for c in self.diterima[-1] for p in c.parts
                if p.function_response and "error" in p.function_response.response]


ANALIS = [
    [("cek_harga_pasar", {}), ("hitung_urgensi_jual", {})],
    [("serahkan_analisis", {"kesimpulan": "Tomat perlu cepat dijual."})],
]


def hitung(harga, kg):
    arg = {"harga_per_kg": harga, "jumlah_kg": kg}
    return [[("hitung_harga_promo", {}), ("simulasi_paket", arg)], [("serahkan_paket", {**arg, "alasan": "Pas."})]]


def tawar(nama, pesan=PESAN):
    return [[("cari_pembeli", {})],
            [("siapkan_penawaran", {"nama_pembeli": nama, "template_pesan": pesan, "alasan": "Langganan."})]]


class TesAgen(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        lingkungan = mock.patch.dict(os.environ, {"AGENT_DB_PATH": os.path.join(folder.name, "a.db")})
        lingkungan.start()
        self.addCleanup(lingkungan.stop)
        os.environ.pop("GEMINI_API_KEY", None)
        tidur = mock.patch.object(agents.time, "sleep")
        self.tidur = tidur.start()
        self.addCleanup(tidur.stop)
        agents._graph = None
        self.sesi = str(uuid.uuid4())

    def jalan(self, *naskah, item=None, buyers=(WARUNG,), **opsi):
        self.palsu = GeminiPalsu(*naskah) if naskah else None
        with mock.patch.object(agents, "_buat_client", return_value=self.palsu):
            return agents.run_agents(self.sesi, {**TOMAT, **(item or {})}, list(buyers), **opsi)

    def judul(self, hasil):
        return [log["step_title"] for log in hasil["logs"]]

    # --- alur dengan Gemini

    def test_pilihan_gemini_dipakai(self):
        h = self.jalan(*ANALIS, *hitung(14000, 18), *tawar("Warung Padang"))
        self.assertEqual(h["status"], "APPROVED")
        self.assertEqual(h["offer"], {
            "buyer_name": "Warung Padang", "proposed_price_per_kg": 14000, "bundle_quantity_kg": 18.0,
            "total_revenue": 252000.0, "approval_status": "AUTO_APPROVED",
            "draft_message": "Halo, ada tomat 18 kg seharga Rp14.000/kg, total Rp252.000. Berminat?"})
        self.assertNotIn("Mode Cadangan (Tanpa AI)", self.judul(h))
        self.assertEqual(set(h["logs"][0]), {"agent_name", "step_title", "reasoning", "tool_used"})

    def test_balasan_asli_gemini_dikirim_balik_dengan_signature(self):
        self.jalan(*ANALIS, *hitung(14000, 18), *tawar("Warung Padang"))
        model = [c for c in self.palsu.diterima[1] if c.role == "model"][0]
        self.assertEqual(model.parts[0].thought_signature, b"ttd")

    def test_harga_di_bawah_batas_dan_stok_berlebih_ditolak(self):
        buruk = [("serahkan_paket", {"harga_per_kg": 9000, "jumlah_kg": 10, "alasan": "x"}),
                 ("serahkan_paket", {"harga_per_kg": 14000, "jumlah_kg": 500, "alasan": "x"})]
        awal, akhir = hitung(14000, 18)
        h = self.jalan(*ANALIS, awal, buruk, akhir, *tawar("Warung Padang"))
        self.assertEqual(h["offer"]["proposed_price_per_kg"], 14000)
        self.assertEqual(h["offer"]["bundle_quantity_kg"], 18)

    def test_tidak_boleh_melewati_tool(self):
        loncat = [("serahkan_analisis", {"kesimpulan": "asal"})]
        h = self.jalan(loncat, *ANALIS, *hitung(14000, 18), *tawar("Warung Padang"))
        self.assertNotIn("asal", " ".join(x["reasoning"] for x in h["logs"]))

    def test_angka_karangan_di_pesan_ditolak(self):
        cari, benar = tawar("Warung Padang")
        ngarang = tawar("Warung Padang", PESAN + " Diskon jadi Rp 5.000!")[1]
        h = self.jalan(*ANALIS, *hitung(14000, 18), cari, ngarang, benar)
        self.assertNotIn("5.000!", h["offer"]["draft_message"])
        self.assertEqual(len(self.palsu.error_terkirim()), 1)

    def test_satuan_ganda_dari_gemini_dibersihkan(self):
        for jumlah, harga, total in (
            ("{jumlah} kg", "{harga} per kg", "Rp{total}"), ("{jumlah} kilogram", "Rp {harga}/kg", "Rp. {total}"),
            ("{jumlah}", "{harga} per kilo", "{total}"), ("{jumlah}kg", "{harga} / Kg", "{total}"),
            ("{jumlah}", "{harga} sekilo", "{total}"),
        ):
            self.sesi = str(uuid.uuid4())
            pesan = f"Ada tomat {jumlah} harga {harga}, total {total}. Kirim per karung."
            h = self.jalan(*ANALIS, *hitung(14000, 18), *tawar("Warung Padang", pesan))
            self.assertEqual(h["offer"]["draft_message"],
                             "Ada tomat 18 kg harga Rp14.000/kg, total Rp252.000. Kirim per karung.")

    def test_juru_tawar_minta_revisi_ke_juru_hitung(self):
        minta = [("cari_pembeli", {})], [("minta_ubah_paket", {"minimal_kg": 40, "alasan": "Swalayan minimal 40 kg."})]
        h = self.jalan(*ANALIS, *hitung(14000, 18), *minta, *hitung(13500, 40), *tawar("Swalayan Segar"), buyers=[SWALAYAN])
        self.assertIn("Minta JuruHitung Mengubah Paket", self.judul(h))
        self.assertEqual(h["offer"]["bundle_quantity_kg"], 40)
        self.assertEqual(h["status"], "WAITING_APPROVAL")

    def test_gemini_mati_di_tengah_jalan(self):
        h = self.jalan(*ANALIS, *[TimeoutError("rahasia")] * 6)  # 3 percobaan x 2 model
        self.assertIsNotNone(h["offer"])
        self.assertEqual(self.judul(h).count("Mode Cadangan (Tanpa AI)"), 1)
        self.assertNotIn("rahasia", str(h["logs"]))

    def test_503_sebentar_dicoba_lagi_di_model_yang_sama(self):
        h = self.jalan(ANALIS[0], gangguan(503), gangguan(503), ANALIS[1], *hitung(14000, 18), *tawar("Warung Padang"))
        self.assertNotIn("Mode Cadangan (Tanpa AI)", self.judul(h))
        self.assertEqual(set(self.palsu.model), {agents.DEFAULT_MODEL})

    def test_503_terus_pindah_model_dan_mulai_percakapan_baru(self):
        h = self.jalan(*ANALIS, *hitung(14000, 18), tawar("x")[0], *[gangguan(503)] * 3, *tawar("Warung Padang"))
        self.assertNotIn("Mode Cadangan (Tanpa AI)", self.judul(h))
        self.assertEqual(self.judul(h).count("Cari Pembeli yang Cocok"), 1)
        self.assertEqual(self.palsu.model[-2:], [agents.DEFAULT_MODEL_KEDUA] * 2)
        self.assertEqual(len(self.palsu.diterima[-2]), 1)

    def test_kuota_habis_langsung_pindah_model(self):
        self.jalan(gangguan(429), *ANALIS, *hitung(14000, 18), *tawar("Warung Padang"))
        self.assertEqual(self.palsu.model[:2], [agents.DEFAULT_MODEL, agents.DEFAULT_MODEL_KEDUA])
        self.tidur.assert_not_called()

    def test_api_key_salah_langsung_mode_cadangan(self):
        h = self.jalan(gangguan(400))
        self.assertEqual(len(self.palsu.model), 1)
        self.assertEqual(self.judul(h).count("Mode Cadangan (Tanpa AI)"), 1)

    def test_batas_waktu_menghentikan_percobaan_ulang(self):
        with mock.patch.object(agents, "BATAS_WAKTU_AGEN", 0):
            h = self.jalan(gangguan(503))
        self.assertEqual(len(self.palsu.model), 1)
        self.assertIsNotNone(h["offer"])

    def test_gemini_berputar_putar_tidak_menggantung(self):
        putar = [[("cek_harga_pasar", {})]] * agents.MAX_LANGKAH
        h = self.jalan(*putar, *hitung(14000, 18), *tawar("Warung Padang"))
        self.assertEqual(h["offer"]["proposed_price_per_kg"], 14000)  # agen berikutnya tetap pakai Gemini

    # --- izin penjual

    def test_berhenti_lalu_disetujui_dengan_harga_baru_setelah_restart(self):
        h = self.jalan(auto_approve_limit=1000)
        self.assertEqual((h["status"], h["offer"]["approval_status"]), ("WAITING_APPROVAL", "PENDING"))
        agents._graph = None  # server restart
        h2 = agents.resume_agents(self.sesi, "APPROVE", 13000)
        self.assertEqual((h2["status"], h2["offer"]["approval_status"]), ("APPROVED", "APPROVED"))
        self.assertEqual(h2["offer"]["total_revenue"], 13000 * h["offer"]["bundle_quantity_kg"])
        self.assertIn("Rp13.000/kg", h2["offer"]["draft_message"])
        self.assertEqual(len(h2["logs"]), 1)

    def test_setuju_dua_kali_ditolak(self):
        self.jalan(auto_approve_limit=1000)
        agents.resume_agents(self.sesi, "APPROVE")
        with self.assertRaises(agents.SesiTidakMenungguIzin):
            agents.resume_agents(self.sesi, "APPROVE")

    def test_batal(self):
        self.jalan(auto_approve_limit=1000)
        self.assertEqual(agents.resume_agents(self.sesi, "REJECT")["offer"]["approval_status"], "REJECTED")

    def test_input_izin_salah(self):
        self.jalan(auto_approve_limit=1000)
        for argumen in (("HAPUS",), ("APPROVE", 0), ("APPROVE", -5)):
            with self.assertRaises(ValueError):
                agents.resume_agents(self.sesi, *argumen)

    # --- skenario ekstrem

    def test_pasar_anjlok_di_bawah_modal_selalu_minta_izin(self):
        h = self.jalan(item={"cost_price_per_kg": 16000}, market_shock=True, auto_approve_limit=1e9)
        self.assertEqual(h["status"], "WAITING_APPROVAL")
        self.assertGreaterEqual(h["offer"]["proposed_price_per_kg"], 16000 * 1.1)

    def test_stok_kosong_atau_busuk_tidak_ditawarkan(self):
        for ubah in ({"stock_kg": 0}, {"shelf_life_days": 0}):
            self.sesi = str(uuid.uuid4())
            h = self.jalan(item=ubah)
            self.assertEqual((h["status"], h["offer"]), ("REJECTED", None))

    def test_stok_sedikit_tidak_pernah_ditawarkan_berlebih(self):
        for stok in (0.04, 2, 3.256):
            self.sesi = str(uuid.uuid4())
            h = self.jalan(item={"stock_kg": stok})
            self.assertLessEqual(h["offer"]["bundle_quantity_kg"], stok)
            self.assertEqual(h["status"], "WAITING_APPROVAL")

    def test_barang_di_luar_csv_tidak_memakai_harga_cabai(self):
        h = self.jalan(item={"commodity_name": "Bayam"})
        self.assertNotIn("61.648", str(h["logs"]))
        self.assertEqual(h["status"], "WAITING_APPROVAL")  # belum ada pembeli yang biasa beli


if __name__ == "__main__":
    unittest.main()
