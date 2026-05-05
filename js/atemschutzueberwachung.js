/**
 * Atemschutzüberwachung – JavaScript
 * Autor: Dominik Mau (https://github.com/dnickmc)
 * Lizenz: CC BY 4.0
 *
 * Config wird aus config.json geladen (Webserver) oder als
 * Inline-Fallback verwendet (direktes Öffnen via file://).
 */

"use strict";

// ── Inline-Fallback-Config ───────────────────────────────
// Wird genutzt wenn config.json nicht per fetch() erreichbar ist.
// Bei Änderungen beide Stellen (hier + config.json) anpassen!
const FALLBACK_CONFIG = {
    title: "Atemschutzüberwachung",
    subtitle: "Feuerwehr Musterstadt",
    rufname_freitext: false,
    vehicles: [
        { group: "BF - HLF 20",    slots: ["AGT 1", "AGT 2", "AGT 3"], callsign_prefix: "1/HLF-1"  },
        { group: "BF - MTF",        slots: ["AGT 1", "AGT 2", "AGT 3"], callsign_prefix: "1/MTF-1"  },
        { group: "BF - TLF 4000",   slots: ["AGT"],                     callsign_prefix: "1/TLF-1"  },
        { group: "FF - HLF 20",     slots: ["AGT 1", "AGT 2", "AGT 3"], callsign_prefix: "4/HLF-1" },
        { group: "FF - LF 20",      slots: ["AGT 1", "AGT 2", "AGT 3"], callsign_prefix: "4/LF-1"  },
        { group: "Sicherungstrupp", slots: ["Sicherungstr. 1", "Sicherungstr. 2", "Sicherungstr. 3"], callsign_prefix: null }
    ],
    pressure: { min: 0, max: 330, default_initial: 300 },
    export: { pdf_filename: "Atemschutzueberwachung" }
};

// ── Hilfsfunktionen ──────────────────────────────────────

function getTodayDate() {
    return new Date().toISOString().split("T")[0];
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function buildVehicleOptions(vehicles) {
    let html = '<option value=""></option>';
    for (const vehicle of vehicles) {
        html += `<optgroup label="${escapeHtml(vehicle.group)}">`;
        for (const slot of vehicle.slots) {
            const label = vehicle.callsign_prefix
                ? `${slot} - ${vehicle.callsign_prefix}`
                : slot;
            html += `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`;
        }
        html += "</optgroup>";
    }
    return html;
}

// ── Rufname-Felder befüllen ──────────────────────────────

/**
 * Befüllt die Rufname-Zellen entweder als Dropdown-Liste
 * oder als Freitext-Input – gesteuert durch config.rufname_freitext.
 * Wenn rufname_freitext = true: zeigt Dropdown + Toggle-Button.
 * Wenn rufname_freitext = false: zeigt nur Dropdown.
 */
function initRufnameFelder(config) {
    const optionsHtml = buildVehicleOptions(config.vehicles);
    const freitextAktiv = config.rufname_freitext === true;

    document.querySelectorAll(".rufname-cell").forEach((cell) => {
        const name = cell.dataset.name;
        cell.innerHTML = "";

        if (freitextAktiv) {
            // Dropdown + Toggle-Button
            const select = document.createElement("select");
            select.className = "rufname-select";
            select.name = name;
            select.innerHTML = optionsHtml;

            const input = document.createElement("input");
            input.type = "text";
            input.className = "beschreibbar rufname-input-freitext";
            input.placeholder = "Freitext...";
            input.style.display = "none";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "toggle-rufname";
            btn.title = "Auf Freitext wechseln";
            btn.textContent = "✏️";

            btn.addEventListener("click", () => {
                const isDropdown = select.style.display !== "none";
                if (isDropdown) {
                    input.value = select.value;
                    select.style.display = "none";
                    input.style.display = "";
                    btn.textContent = "📋";
                    btn.title = "Zurück zur Liste";
                } else {
                    const match = [...select.options].find(o => o.value === input.value);
                    select.value = match ? match.value : "";
                    input.style.display = "none";
                    select.style.display = "";
                    btn.textContent = "✏️";
                    btn.title = "Auf Freitext wechseln";
                }
            });

            cell.appendChild(select);
            cell.appendChild(input);
            cell.appendChild(btn);
        } else {
            // Nur Dropdown, volle Breite
            const select = document.createElement("select");
            select.className = "rufname-select";
            select.name = name;
            select.innerHTML = optionsHtml;
            cell.appendChild(select);
        }
    });
}

// ── Seitenaufbau aus Config ──────────────────────────────

function initPage(config) {
    // Titel & Untertitel
    const subtitleEl = document.getElementById("table-subtitle");
    if (subtitleEl) subtitleEl.textContent = `${config.title} – ${config.subtitle}`;

    // Datum
    const datumInput = document.getElementById("Datum");
    if (datumInput) datumInput.value = getTodayDate();

    // Rufname-Felder
    initRufnameFelder(config);

    // Druckwerte
    document.querySelectorAll("input.druck-initial").forEach((input) => {
        input.min = config.pressure.min;
        input.max = config.pressure.max;
        input.value = config.pressure.default_initial;
        input.placeholder = String(config.pressure.default_initial);
    });
    document.querySelectorAll("input.druck-field").forEach((input) => {
        input.min = config.pressure.min;
        input.max = config.pressure.max;
    });

    window._asgConfig = config;
}

// ── Config laden (mit Fallback) ──────────────────────────

function loadConfig() {
    return fetch("config.json")
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .catch((err) => {
            console.warn("config.json nicht ladbar, nutze Inline-Fallback:", err);
            return FALLBACK_CONFIG;
        });
}

// ── PDF-Export ───────────────────────────────────────────

/**
 * Rendert die Tabelle via html2canvas in voller Tabellenbreite
 * und bettet sie randlos auf eine DIN-A4-Querseite ein.
 */
function exportPDF() {
    const config = window._asgConfig || FALLBACK_CONFIG;
    const baseFilename = config.export?.pdf_filename || "Atemschutzueberwachung";
    const einsatzId = document.getElementById("EinsatzID")?.value || "";
    const filename = `${baseFilename}_${einsatzId || getTodayDate()}.pdf`;

    const element = document.getElementById("schutz-form");
    const exportBtn = document.getElementById("btn-export");

    if (exportBtn) {
        exportBtn.disabled = true;
        exportBtn.textContent = "⏳ Wird erstellt…";
    }

    // Toggle-Buttons vor dem Rendern verstecken
    document.querySelectorAll(".toggle-rufname").forEach(b => b.style.visibility = "hidden");

    // Tatsächliche Breite der Tabelle ermitteln damit nichts abgeschnitten wird
    const tableWidth = element.scrollWidth;
    const tableHeight = element.scrollHeight;

    html2canvas(element, {
        scale: 3,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: tableWidth,
        width: tableWidth,
        height: tableHeight,
    })
    .then((canvas) => {
        const imgData = canvas.toDataURL("image/jpeg", 1.0);
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

        // Randlos auf volle A4-Querseite (297 × 210 mm)
        pdf.addImage(imgData, "JPEG", 0, 0, 297, 210);
        pdf.save(filename);
    })
    .catch((err) => {
        console.error("PDF-Export fehlgeschlagen:", err);
        alert("PDF-Export fehlgeschlagen. Bitte versuche es erneut.");
    })
    .finally(() => {
        document.querySelectorAll(".toggle-rufname").forEach(b => b.style.visibility = "");
        if (exportBtn) {
            exportBtn.disabled = false;
            exportBtn.textContent = "📄 Exportieren als PDF";
        }
    });
}

// ── Textarea Auto-Expand (alle gleich hoch) ──────────────

document.addEventListener("input", function (event) {
    if (event.target.tagName.toLowerCase() === "textarea" &&
        event.target.classList.contains("auto-expand")) {
        const textareas = document.querySelectorAll("textarea.auto-expand");
        textareas.forEach(ta => ta.style.height = "auto");
        let maxHeight = 0;
        textareas.forEach(ta => { maxHeight = Math.max(maxHeight, ta.scrollHeight); });
        textareas.forEach(ta => ta.style.height = maxHeight + "px");
    }
});

// ── Einstiegspunkt ───────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
    loadConfig().then(config => initPage(config));

    document.getElementById("btn-export")?.addEventListener("click", exportPDF);
    document.getElementById("btn-reset")?.addEventListener("click", () => {
        if (confirm("Formular wirklich zurücksetzen?")) location.reload();
    });
});
