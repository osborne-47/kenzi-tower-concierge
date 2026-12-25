"use client";

import React, { useState, useEffect } from "react";
import { QRCodeCanvas } from "qrcode.react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

interface RoomItem {
  number: string;
  active: boolean;
}

interface HotelConfig {
  id: string;
  name: string;
  city: string;
  logo: string;
  themeColor: string;
  description: string;
  wifiInfo: string;
  websiteUrl: string;
  knowledgeNotes: string[];
  rooms: RoomItem[];
}

const DEFAULT_HOTELS: HotelConfig[] = [
  {
    id: "kenzi-tower",
    name: "Kenzi Tower Hotel",
    city: "Casablanca",
    logo: "",
    themeColor: "#d4af37",
    description: "Hôtel 5 étoiles au Twin Center à Casablanca.",
    wifiInfo: "Réseau 'Kenzi-Guest', accès libre.",
    websiteUrl: "",
    knowledgeNotes: ["Sky 28 : 17h à 01h au 28ème étage.", "Sensori Spa : 09h à 21h."],
    rooms: Array.from({ length: 10 }, (_, i) => ({ number: String(101 + i), active: true })),
  },
];

export default function AdminHotelPanel() {
  const [hotels, setHotels] = useState<HotelConfig[]>(DEFAULT_HOTELS);
  const [editingHotel, setEditingHotel] = useState<HotelConfig | null>(null);

  // Formulaire de création
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("Casablanca");
  const [newRoomCount, setNewRoomCount] = useState<number>(10);
  const [newColor, setNewColor] = useState("#d4af37");
  const [newLogo, setNewLogo] = useState("");

  // État du panneau d'édition
  const [noteInput, setNoteInput] = useState("");
  const [scrapeUrl, setScrapeUrl] = useState("");
  const [scraping, setScraping] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedRoom, setCopiedRoom] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch(`${API_BASE_URL}/api/hotels`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.hotels) && data.hotels.length > 0) {
          setHotels(data.hotels);
        }
      })
      .catch(() => {
        // Fallback local si le backend est arrêté
      });
  }, []);

  const readImageAsDataUrl = (file: File, cb: (url: string) => void) => {
    if (["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      const reader = new FileReader();
      reader.onloadend = () => cb(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      alert("Veuillez choisir un fichier PNG, JPEG ou WebP.");
    }
  };

  const handleCreateHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const slug = newName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const rooms: RoomItem[] = Array.from({ length: Math.max(1, Number(newRoomCount)) }, (_, i) => ({
      number: String(101 + i),
      active: true,
    }));

    const hotel: HotelConfig = {
      id: slug || `hotel-${Date.now()}`,
      name: newName.trim(),
      city: newCity.trim(),
      logo: newLogo,
      themeColor: newColor,
      description: "",
      wifiInfo: "",
      websiteUrl: "",
      knowledgeNotes: [],
      rooms,
    };

    try {
      const res = await fetch(`${API_BASE_URL}/api/hotels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hotel),
      });
      if (res.ok) {
        const data = await res.json();
        setHotels((prev) => [data.hotel, ...prev]);
        setEditingHotel(data.hotel);
      } else {
        setHotels((prev) => [hotel, ...prev]);
        setEditingHotel(hotel);
      }
    } catch {
      setHotels((prev) => [hotel, ...prev]);
      setEditingHotel(hotel);
    }

    setNewName("");
    setNewRoomCount(10);
    setNewLogo("");
  };

  const handleDeleteHotel = async (id: string) => {
    if (!confirm("Supprimer définitivement cet hôtel ?")) return;
    try {
      await fetch(`${API_BASE_URL}/api/hotels/${id}`, { method: "DELETE" });
    } catch {
      // Ignorer si hors ligne
    }
    setHotels((prev) => prev.filter((h) => h.id !== id));
    if (editingHotel?.id === id) setEditingHotel(null);
  };

  const handleSaveEdit = async (updatedHotel: HotelConfig) => {
    setSaving(true);
    setEditingHotel(updatedHotel);
    setHotels((prev) => prev.map((h) => (h.id === updatedHotel.id ? updatedHotel : h)));
    try {
      await fetch(`${API_BASE_URL}/api/hotels/${updatedHotel.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedHotel),
      });
    } catch {
      // Sauvegarde locale conservée
    } finally {
      setSaving(false);
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHotel || !noteInput.trim()) return;
    const updated = {
      ...editingHotel,
      knowledgeNotes: [...editingHotel.knowledgeNotes, noteInput.trim()],
    };
    setNoteInput("");
    handleSaveEdit(updated);
  };

  const handleRemoveNote = (index: number) => {
    if (!editingHotel) return;
    const updated = {
      ...editingHotel,
      knowledgeNotes: editingHotel.knowledgeNotes.filter((_, i) => i !== index),
    };
    handleSaveEdit(updated);
  };

  const handleScrapeWebsite = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || !editingHotel || !scrapeUrl.trim()) return;
    e.preventDefault();
    setScraping(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/scrape-hotel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: scrapeUrl.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        const updated = {
          ...editingHotel,
          websiteUrl: data.url,
          knowledgeNotes: [
            ...editingHotel.knowledgeNotes,
            `[Extrait web - ${data.url}] : ${data.extracted_text}`,
          ],
        };
        handleSaveEdit(updated);
        setScrapeUrl("");
      } else {
        alert(data.error || "Impossible d'extraire ce site.");
      }
    } catch {
      alert("Le backend n'est pas joignable pour extraire ce lien.");
    } finally {
      setScraping(false);
    }
  };

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHotel || !newRoomNumber.trim()) return;
    if (editingHotel.rooms.some((r) => r.number === newRoomNumber.trim())) {
      alert("Cette chambre existe déjà.");
      return;
    }
    const updated = {
      ...editingHotel,
      rooms: [...editingHotel.rooms, { number: newRoomNumber.trim(), active: true }],
    };
    setNewRoomNumber("");
    handleSaveEdit(updated);
  };

  const toggleRoomActive = (roomNum: string) => {
    if (!editingHotel) return;
    const updated = {
      ...editingHotel,
      rooms: editingHotel.rooms.map((r) =>
        r.number === roomNum ? { ...r, active: !r.active } : r
      ),
    };
    handleSaveEdit(updated);
  };

  const copyRoomLink = (hotelId: string, roomNum: string) => {
    const url = `${origin}/?hotel=${hotelId}&room=${roomNum}`;
    navigator.clipboard.writeText(url);
    setCopiedRoom(roomNum);
    setTimeout(() => setCopiedRoom(null), 1500);
  };

  // --- VUE D'ÉDITION D'UN HÔTEL ---
  if (editingHotel) {
    return (
      <div className="min-h-screen bg-[#0b0e14] text-slate-100 p-6 font-sans">
        <div className="max-w-7xl mx-auto">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setEditingHotel(null)}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm cursor-pointer"
              >
                ← Retour
              </button>
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center font-bold overflow-hidden border"
                style={{ borderColor: editingHotel.themeColor, backgroundColor: "rgba(255,255,255,0.05)" }}
              >
                {editingHotel.logo ? (
                  <img src={editingHotel.logo} alt={editingHotel.name} className="w-full h-full object-contain" />
                ) : (
                  <span style={{ color: editingHotel.themeColor }}>{editingHotel.name.charAt(0)}</span>
                )}
              </div>
              <div>
                <h1 className="text-2xl font-bold">{editingHotel.name}</h1>
                <p className="text-xs text-slate-400">
                  {editingHotel.city} • {editingHotel.rooms.length} chambres • {saving ? "Sauvegarde..." : "Enregistré"}
                </p>
              </div>
            </div>
            <button
              onClick={() => handleSaveEdit(editingHotel)}
              style={{ backgroundColor: editingHotel.themeColor }}
              className="text-slate-950 font-bold px-5 py-2.5 rounded-lg text-sm cursor-pointer"
            >
              Enregistrer les modifications
            </button>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* PANNEAU GAUCHE : Logo, description, Wi-Fi, Mini-chat infos, Lien site web */}
            <aside className="lg:col-span-5 space-y-5 bg-slate-900/60 border border-slate-800 rounded-2xl p-5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Nom & Couleur du thème</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingHotel.name}
                    onChange={(e) => setEditingHotel({ ...editingHotel, name: e.target.value })}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    type="color"
                    value={editingHotel.themeColor}
                    onChange={(e) => setEditingHotel({ ...editingHotel, themeColor: e.target.value })}
                    className="w-12 h-10 rounded cursor-pointer bg-transparent border border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Modifier le logo (.PNG / .JPG)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      readImageAsDataUrl(file, (logo) => handleSaveEdit({ ...editingHotel, logo }));
                    }
                  }}
                  className="text-xs text-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description de l'hôtel</label>
                <textarea
                  rows={3}
                  value={editingHotel.description}
                  onChange={(e) => setEditingHotel({ ...editingHotel, description: e.target.value })}
                  placeholder="Décrivez l'ambiance, les services, la localisation..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Informations Wi-Fi</label>
                <input
                  type="text"
                  value={editingHotel.wifiInfo}
                  onChange={(e) => setEditingHotel({ ...editingHotel, wifiInfo: e.target.value })}
                  placeholder="ex: Réseau 123X — Mot de passe : K"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              {/* Lien site web + Entrée */}
              <div className="border-t border-slate-800 pt-4">
                <label className="block text-xs font-semibold text-amber-400 mb-1">
                  Coller le site web de l'hôtel (appuyer sur Entrée pour copier les infos)
                </label>
                <input
                  type="url"
                  value={scrapeUrl}
                  onChange={(e) => setScrapeUrl(e.target.value)}
                  onKeyDown={handleScrapeWebsite}
                  placeholder="https://www.exemple-hotel.com"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                />
                {scraping && <p className="text-xs text-amber-400 mt-1">Extraction des informations en cours...</p>}
              </div>

              {/* Mini-chat pour ajouter des paragraphes / particularités */}
              <div className="border-t border-slate-800 pt-4">
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Base de connaissances (mini-chat d'informations)
                </label>
                <div className="max-h-48 overflow-y-auto space-y-2 mb-3 pr-1">
                  {editingHotel.knowledgeNotes.length === 0 && (
                    <p className="text-xs text-slate-500 italic">
                      Ajoutez une note (ex: "Le Wi-Fi s'appelle 123X, mot de passe K").
                    </p>
                  )}
                  {editingHotel.knowledgeNotes.map((note, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-xs"
                    >
                      <span className="text-slate-200 break-words">{note}</span>
                      <button
                        onClick={() => handleRemoveNote(idx)}
                        className="text-slate-500 hover:text-red-400 cursor-pointer shrink-0"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Ajouter un paragraphe ou une info..."
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: editingHotel.themeColor }}
                    className="text-slate-950 font-bold px-3 py-2 rounded-lg text-xs cursor-pointer"
                  >
                    Ajouter
                  </button>
                </form>
              </div>
            </aside>

            {/* PANNEAU DROIT : Chambres & QR Codes */}
            <section className="lg:col-span-7 bg-slate-900/60 border border-slate-800 rounded-2xl p-5">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                <h2 className="text-lg font-bold">Chambres & QR Codes</h2>
                <form onSubmit={handleAddRoom} className="flex gap-2">
                  <input
                    type="text"
                    value={newRoomNumber}
                    onChange={(e) => setNewRoomNumber(e.target.value)}
                    placeholder="N° chambre (ex: 304)"
                    className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm w-44"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: editingHotel.themeColor }}
                    className="text-slate-950 font-bold px-4 py-1.5 rounded-lg text-sm cursor-pointer"
                  >
                    + Ajouter
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 max-h-[680px] overflow-y-auto pr-1">
                {editingHotel.rooms.map((room) => {
                  const roomUrl = `${origin}/?hotel=${editingHotel.id}&room=${room.number}`;
                  return (
                    <div
                      key={room.number}
                      className={`rounded-xl border p-4 flex flex-col items-center gap-3 transition ${
                        room.active
                          ? "bg-slate-950 border-slate-700"
                          : "bg-slate-950/40 border-slate-800 opacity-60"
                      }`}
                    >
                      <div className="w-full flex justify-between items-center">
                        <span className="font-bold text-sm">Chambre {room.number}</span>
                        <button
                          onClick={() => toggleRoomActive(room.number)}
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                            room.active
                              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {room.active ? "Active" : "Inactive"}
                        </button>
                      </div>

                      {room.active && origin && (
                        <div className="bg-white p-2 rounded-lg">
                          <QRCodeCanvas value={roomUrl} size={96} />
                        </div>
                      )}

                      <div className="w-full flex gap-2">
                        <button
                          onClick={() => copyRoomLink(editingHotel.id, room.number)}
                          className="flex-1 text-xs py-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                        >
                          {copiedRoom === room.number ? "Copié ✓" : "Copier"}
                        </button>
                        <a
                          href={`/?hotel=${editingHotel.id}&room=${room.number}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ backgroundColor: editingHotel.themeColor }}
                          className="flex-1 text-center text-xs py-1.5 rounded text-slate-950 font-bold"
                        >
                          Ouvrir ↗
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // --- VUE PRINCIPALE : LISTE & CRÉATION D'HÔTELS ---
  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 p-8 font-sans">
      <div className="max-w-7xl mx-auto">
        <header className="flex justify-between items-center border-b border-amber-500/20 pb-6 mb-8">
          <div>
            <div className="text-[11px] tracking-[2px] uppercase text-amber-400 font-bold mb-1">
              Layane • Plateforme Multi-Hôtels
            </div>
            <h1 className="text-3xl font-bold">Console d'Administration</h1>
          </div>
          <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full px-4 py-1.5 font-semibold">
            ● Production Live
          </span>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Formulaire création */}
          <form
            onSubmit={handleCreateHotel}
            className="lg:col-span-4 bg-slate-900/60 border border-amber-500/30 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-lg font-bold text-amber-400">✦ Ajouter un Hôtel</h2>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Nom de l'hôtel</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                placeholder="ex: Four Seasons Casablanca"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Ville</label>
                <input
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Nb Chambres</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newRoomCount}
                  onChange={(e) => setNewRoomCount(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Couleur de l'hôtel</label>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-16 h-9 bg-transparent border border-slate-700 rounded cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Logo / Photo (.PNG / .JPG)</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readImageAsDataUrl(file, setNewLogo);
                }}
                className="text-xs text-slate-400"
              />
              {newLogo && (
                <img src={newLogo} alt="Aperçu" className="mt-2 h-14 object-contain rounded bg-slate-950 p-1" />
              )}
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer"
            >
              Créer & Ouvrir l'éditeur
            </button>
          </form>

          {/* Liste des hôtels */}
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-lg font-bold mb-2">Établissements ({hotels.length})</h2>
            {hotels.map((hotel) => (
              <div
                key={hotel.id}
                className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center font-bold overflow-hidden border shrink-0"
                    style={{ borderColor: hotel.themeColor, backgroundColor: "rgba(255,255,255,0.04)" }}
                  >
                    {hotel.logo ? (
                      <img src={hotel.logo} alt={hotel.name} className="w-full h-full object-contain" />
                    ) : (
                      <span style={{ color: hotel.themeColor }}>{hotel.name.charAt(0)}</span>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-base">{hotel.name}</div>
                    <div className="text-xs text-slate-400">
                      {hotel.city} • {hotel.rooms.length} chambres
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setEditingHotel(hotel)}
                    className="px-4 py-2 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 text-xs font-semibold cursor-pointer"
                  >
                    Éditer
                  </button>
                  <button
                    onClick={() => handleDeleteHotel(hotel.id)}
                    className="px-3 py-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 text-xs font-semibold cursor-pointer"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}