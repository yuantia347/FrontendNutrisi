
import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";

function Navbar() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Tutup menu ketika berpindah halaman
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Judul halaman sesuai URL
  const getPageTitle = () => {
    if (location.pathname === "/tanaman") {
      return "Informasi Tanaman";
    }

    if (location.pathname === "/grafik") {
      return "Grafik";
    }

    if (location.pathname === "/histori") {
      return "Histori";
    }

    return "Dashboard";
  };

  return (
    <>
      {/* ==========================================
          HEADER JUDUL DAN HAMBURGER
      ========================================== */}

      <div className="navbar-header">

        <div className="page-title">
          {getPageTitle()}
        </div>

        <button
          type="button"
          className={`mobile-menu-toggle ${
            menuOpen ? "is-open" : ""
          }`}
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={menuOpen}
          aria-controls="main-navbar"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

      </div>

      {/* ==========================================
          NAVBAR
      ========================================== */}

      <nav
        id="main-navbar"
        className={`navbar ${menuOpen ? "mobile-open" : ""}`}
      >

        <div className="nav-menu">

          <NavLink
            to="/dashboard"
            onClick={() => setMenuOpen(false)}
          >
            Dashboard
          </NavLink>

          <NavLink
            to="/tanaman"
            onClick={() => setMenuOpen(false)}
          >
            Informasi Tanaman
          </NavLink>

          <NavLink
            to="/grafik"
            onClick={() => setMenuOpen(false)}
          >
            Grafik
          </NavLink>

          <NavLink
            to="/histori"
            onClick={() => setMenuOpen(false)}
          >
            Histori
          </NavLink>

        </div>

        {/* LOGOUT */}

        <button type="button" className="logout">
          Logout
        </button>

      </nav>

      {/* ==========================================
          STYLE
      ========================================== */}

      <style>{`

        /* ==========================================
           HEADER DESKTOP
        ========================================== */

        .navbar-header {
          display: contents;
        }

        /* ==========================================
           JUDUL HALAMAN
        ========================================== */

        .page-title {
          position: absolute;

          top: 22px;
          left: 30px;

          z-index: 1000;

          display: flex;
          align-items: center;
          justify-content: center;

          min-height: 48px;

          padding: 0 18px;

          border: 1.3px solid #555;
          border-radius: 25px;

          background: rgba(255, 255, 255, 0.12);

          color: #26332f;

          font-size: 16px;
          font-weight: 500;

          white-space: nowrap;

          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
        }

        /* ==========================================
           NAVBAR DESKTOP
        ========================================== */

        .navbar {
          position: absolute;

          top: 22px;
          right: 28px;

          z-index: 1000;

          display: flex;

          align-items: center;
          justify-content: flex-end;

          gap: 10px;

          padding: 0;
          margin: 0;

          background: transparent;

          border: none;
          box-shadow: none;
        }

        /* ==========================================
           MENU NAVBAR
        ========================================== */

        .nav-menu {
          height: 54px;

          display: flex;
          align-items: center;

          gap: 0;
          padding: 0 5px;

          background: rgba(255, 255, 255, 0.42);

          border: 1px solid rgba(255, 255, 255, 0.50);
          border-radius: 28px;

          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);

          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
        }

        /* ==========================================
           LINK NAVBAR
        ========================================== */

        .nav-menu a {
          height: 46px;

          display: flex;

          align-items: center;
          justify-content: center;

          padding: 0 18px;

          border-radius: 24px;

          text-decoration: none;

          color: #26332f;

          font-size: 13px;
          font-weight: 500;

          white-space: nowrap;

          transition: all 0.2s ease;
        }

        .nav-menu a:hover {
          color: #4f8d68;

          background: rgba(255, 255, 255, 0.30);
        }

        .nav-menu a.active {
          color: #ffffff;

          background: rgba(139, 201, 143, 0.88);

          font-weight: 500;

          box-shadow: 0 2px 5px rgba(0, 0, 0, 0.04);
        }

        /* ==========================================
           LOGOUT DESKTOP
        ========================================== */

        .logout {
          height: 54px;
          min-width: 120px;

          padding: 0 24px;

          border: 1px solid rgba(255, 255, 255, 0.50);
          outline: none;

          border-radius: 28px;

          background: rgba(255, 255, 255, 0.42);

          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);

          color: #e05a5a;

          font-family: inherit;
          font-size: 13px;
          font-weight: 500;

          cursor: pointer;

          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);

          transition: all 0.2s ease;
        }

        .logout:hover {
          background: rgba(255, 255, 255, 0.55);

          color: #d94b4b;

          transform: translateY(-1px);
        }

        .logout:active {
          transform: scale(0.97);
        }

        /* ==========================================
           HAMBURGER DISEMBUNYIKAN PADA DESKTOP
        ========================================== */

        .mobile-menu-toggle {
          display: none;
        }

        /* ==========================================
           TABLET
        ========================================== */

        @media (max-width: 1200px) {

          .page-title {
            left: 25px;
          }

          .navbar {
            right: 25px;
          }

          .nav-menu a {
            padding: 0 14px;
            font-size: 12px;
          }

          .logout {
            min-width: 105px;
            padding: 0 18px;
          }

        }

        /* ==========================================
           RESPONSIVE KHUSUS HP
        ========================================== */

        @media (max-width: 768px) {

          /* HEADER SATU BARIS */

          .navbar-header {
            position: relative;

            display: flex;

            flex-direction: row;

            align-items: center;
            justify-content: space-between;

            width: 100%;
            min-width: 0;

            padding: 15px 12px;

            margin: 0;

            gap: 12px;

            box-sizing: border-box;

            z-index: 1000;
          }

          /* JUDUL HALAMAN SEBELAH KIRI */

          .navbar-header .page-title {
            position: static;

            top: auto;
            left: auto;

            display: flex;

            align-items: center;
            justify-content: center;

            width: fit-content;
            max-width: calc(100% - 56px);

            height: 44px;
            min-height: 44px;

            margin: 0;
            padding: 0 16px;

            border: 1.3px solid #555;
            border-radius: 25px;

            background: rgba(255, 255, 255, 0.12);

            font-size: 14px;
            font-weight: 500;

            white-space: nowrap;

            box-sizing: border-box;
          }

          /* HAMBURGER SEBELAH KANAN */

          .navbar-header .mobile-menu-toggle {
            position: static;

            top: auto;
            right: auto;

            display: flex;

            flex-direction: column;

            align-items: center;
            justify-content: center;

            gap: 5px;

            width: 44px;
            min-width: 44px;

            height: 44px;
            min-height: 44px;

            margin: 0;
            padding: 0;

            flex-shrink: 0;

            border: 1px solid rgba(255, 255, 255, 0.8);
            border-radius: 13px;

            background: rgba(255, 255, 255, 0.65);

            box-shadow: 0 3px 10px rgba(0, 0, 0, 0.06);

            cursor: pointer;

            box-sizing: border-box;
          }

          /* GARIS HAMBURGER */

          .mobile-menu-toggle span {
            display: block;

            width: 21px;
            height: 2px;

            background: #26332f;

            border-radius: 3px;

            transition:
              transform 0.25s ease,
              opacity 0.25s ease;
          }

          /* ANIMASI HAMBURGER MENJADI X */

          .mobile-menu-toggle.is-open span:nth-child(1) {
            transform: translateY(7px) rotate(45deg);
          }

          .mobile-menu-toggle.is-open span:nth-child(2) {
            opacity: 0;
          }

          .mobile-menu-toggle.is-open span:nth-child(3) {
            transform: translateY(-7px) rotate(-45deg);
          }

          /* NAVBAR MOBILE */

          .navbar {
            display: none;

            position: relative;

            top: auto;
            left: auto;
            right: auto;

            width: calc(100% - 24px);
            max-width: none;

            margin: 0 12px 12px;
            padding: 10px;

            z-index: 1100;

            flex-direction: column;

            align-items: stretch;
            justify-content: flex-start;

            gap: 8px;

            background: #f4f8f5;

            border: 1px solid rgba(255, 255, 255, 0.9);
            border-radius: 16px;

            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.10);

            box-sizing: border-box;
          }

          /* TAMPILKAN MENU */

          .navbar.mobile-open {
            display: flex;

            animation: mobileMenuIn 0.2s ease;
          }

          @keyframes mobileMenuIn {

            from {
              opacity: 0;
              transform: translateY(-8px);
            }

            to {
              opacity: 1;
              transform: translateY(0);
            }

          }

          /* MENU VERTIKAL */

          .nav-menu {
            display: flex;

            flex-direction: column;
            align-items: stretch;

            width: 100%;
            height: auto;

            gap: 5px;
            padding: 0;

            background: transparent;

            border: none;
            border-radius: 0;

            box-shadow: none;

            backdrop-filter: none;
            -webkit-backdrop-filter: none;

            box-sizing: border-box;
          }

          /* LINK NAVIGASI MOBILE */

          .nav-menu a {
            display: flex;

            align-items: center;
            justify-content: flex-start;

            width: 100%;
            height: 44px;

            padding: 0 15px;

            font-size: 13px;
            font-weight: 500;

            border-radius: 10px;

            box-sizing: border-box;
          }

          .nav-menu a:hover {
            background: #e4efe6;
          }

          .nav-menu a.active {
            background: #99cd9b;

            color: #ffffff;
          }

          /* LOGOUT MOBILE */

          .navbar .logout {
            display: flex;

            align-items: center;
            justify-content: flex-start;

            width: 100%;
            min-width: 0;

            height: 44px;

            margin: 3px 0 0;
            padding: 0 15px;

            font-size: 13px;
            font-weight: 500;

            color: #e05a5a;
            background: #fbeeee;

            border: none;
            border-radius: 10px;

            box-shadow: none;

            backdrop-filter: none;
            -webkit-backdrop-filter: none;

            box-sizing: border-box;
          }

          .navbar .logout:hover {
            background: #f8e0e0;

            transform: none;
          }

        }

        /* ==========================================
           HP DENGAN LAYAR KECIL
        ========================================== */

        @media (max-width: 360px) {

          .navbar-header {
            padding: 12px 10px;
            gap: 8px;
          }

          .navbar-header .page-title {
            height: 42px;
            min-height: 42px;

            padding: 0 12px;

            font-size: 12px;
          }

          .navbar-header .mobile-menu-toggle {
            width: 42px;
            min-width: 42px;

            height: 42px;
            min-height: 42px;
          }

          .nav-menu a {
            font-size: 12px;
          }

        }

      `}</style>
    </>
  );
}

export default Navbar;
