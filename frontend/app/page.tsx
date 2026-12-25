"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

type Language = "fr" | "en" | "ar";

interface Message {
  role: "user" | "concierge";
  content: string;
}

interface HotelInfo {
  id: string;
  name: string;
  city: string;
  logo: string;
  themeColor: string;
  wifiInfo: string;
}

const UI_TEXTS = {
  fr: {
    welcome: (hotel: string, room: string) =>
      `Bienvenue à ${hotel}. Je suis Layane, votre Concierge Virtuel pour la Suite ${room}. Comment puis-je vous accompagner ?`,
    placeholder: "Posez une question ou demandez un service...",
    send: "Envoyer",
    thinking: "Layane vous répond...",
    error: "Une difficulté technique temporaire est survenue. Veuillez contacter la réception au 0.",
    badgeSuite: "Suite",
    quick: [
      { label: "📶 Wi-Fi", prompt: "Quel est le mot de passe Wi-Fi ?" },
      { label: "🛎️ Serviettes", prompt: "Pouvez-vous m'apporter des serviettes supplémentaires en chambre ?" },
      { label: "🍽️ Restaurant", prompt: "Quels sont vos recommandations de restaurant et horaires ?" },
      { label: "🚕 Taxi", prompt: "Pouvez-vous m'organiser un taxi ?" },
    ],
  },
  en: {
    welcome: (hotel: string, room: string) =>
      `Welcome to ${hotel}. I am Layane, your Virtual Concierge for Suite ${room}. How may I assist you?`,
    placeholder: "Ask a question or request a service...",
    send: "Send",
    thinking: "Layane is typing...",
    error: "A temporary technical issue occurred. Please dial 0 for front desk assistance.",
    badgeSuite: "Suite",
    quick: [
      { label: "📶 Wi-Fi", prompt: "What is the guest Wi-Fi network and password?" },
      { label: "🛎️ Fresh Towels", prompt: "Could you please send extra fresh towels to my room?" },
      { label: "🍽️ Dining", prompt: "Could you recommend a restaurant and opening hours?" },
      { label: "🚕 Taxi", prompt: "Could you arrange a taxi for me?" },
    ],
  },
  ar: {
    welcome: (hotel: string, room: string) =>
      `مرحباً بكم في ${hotel}. أنا ليان، بوابكم الافتراضي للجناح ${room}. كيف يمكنني خدمتكم؟`,
    placeholder: "اكتب استفسارك أو طلبك هنا...",
    send: "إرسال",
    thinking: "ليان تقوم بالرد...",
    error: "حدث عطل فني مؤقت. يرجى الاتصال بمكتب الاستقبال عبر الرقم 0.",
    badgeSuite: "جناح",
    quick: [
      { label: "📶 واي فاي", prompt: "ما هي تفاصيل شبكة الواي فاي بالفندق؟" },
      { label: "🛎️ مناشف", prompt: "هل يمكنكم إرسال مناشف إضافية إلى الجناح من فضلكم؟" },
      { label: "🍽️ مطعم", prompt: "ما هي اقتراحاتكم للمطاعم وأوقات العمل؟" },
      { label: "🚕 تاكسي", prompt: "هل يمكنكم طلب سيارة أجرة لي؟" },
    ],
  },
};

function ConciergeChat() {
  const searchParams = useSearchParams();
  const hotelId = searchParams.get("hotel") || "kenzi-tower";
  const roomNumber = searchParams.get("room") || "304";
  const [lang, setLang] = useState<Language>("fr");

  const [hotel, setHotel] = useState<HotelInfo>({
    id: hotelId,
    name: hotelId.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
    city: "Casablanca",
    logo: "",
    themeColor: "#d4af37",
    wifiInfo: "",
  });

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const t = UI_TEXTS[lang];
  const isRtl = lang === "ar";

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/hotels/${hotelId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setHotel(data);
          setMessages([{ role: "concierge", content: UI_TEXTS[lang].welcome(data.name, roomNumber) }]);
        } else {
          setMessages([{ role: "concierge", content: UI_TEXTS[lang].welcome(hotel.name, roomNumber) }]);
        }
      })
      .catch(() => {
        setMessages([{ role: "concierge", content: UI_TEXTS[lang].welcome(hotel.name, roomNumber) }]);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelId, roomNumber]);

  const handleLanguageChange = (newLang: Language) => {
    setLang(newLang);
    if (messages.length <= 1) {
      setMessages([{ role: "concierge", content: UI_TEXTS[newLang].welcome(hotel.name, roomNumber) }]);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (textToSend?: string) => {
    const message = textToSend || input;
    if (!message.trim() || loading) return;

    const newMessages: Message[] = [...messages, { role: "user", content: message }];
    setMessages(newMessages);
    if (!textToSend) setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel_id: hotel.id,
          hotel_name: hotel.name,
          guest_message: message,
          room_number: roomNumber,
        }),
      });

      if (!res.ok) throw new Error("Erreur");
      const data = await res.json();
      setMessages([...newMessages, { role: "concierge", content: data.reply }]);
    } catch {
      setMessages([...newMessages, { role: "concierge", content: t.error }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="flex flex-col h-screen bg-slate-950 text-slate-100 font-sans">
      <header className="bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-6 py-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          {hotel.logo ? (
            <img src={hotel.logo} alt={hotel.name} className="w-10 h-10 object-contain rounded-lg bg-slate-950 p-1" />
          ) : (
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center font-bold border"
              style={{ borderColor: hotel.themeColor, color: hotel.themeColor }}
            >
              {hotel.name.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-lg font-bold tracking-wide uppercase" style={{ color: hotel.themeColor }}>
              {hotel.name}
            </h1>
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Layane • Concierge Privé</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
            {(["fr", "en", "ar"] as Language[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleLanguageChange(item)}
                style={lang === item ? { backgroundColor: hotel.themeColor } : undefined}
                className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                  lang === item ? "text-slate-950 font-bold" : "text-slate-400 hover:text-white"
                }`}
              >
                {item.toUpperCase()}
              </button>
            ))}
          </div>

          <span
            className="text-xs font-semibold px-3 py-1 rounded-full border whitespace-nowrap"
            style={{
              color: hotel.themeColor,
              borderColor: `${hotel.themeColor}55`,
              backgroundColor: `${hotel.themeColor}18`,
            }}
          >
            {t.badgeSuite} {roomNumber}
          </span>
        </div>
      </header>

      <div className="bg-slate-900/40 border-b border-slate-800/60 px-6 py-2.5 flex gap-2 overflow-x-auto text-xs">
        {t.quick.map((btn, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => sendMessage(btn.prompt)}
            className="bg-slate-800/80 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-full border border-slate-700 whitespace-nowrap transition cursor-pointer"
          >
            {btn.label}
          </button>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              style={m.role === "user" ? { backgroundColor: hotel.themeColor, color: "#0b0e14" } : undefined}
              className={`max-w-[85%] sm:max-w-[70%] rounded-2xl p-4 text-sm leading-relaxed shadow-lg ${
                m.role === "user"
                  ? "font-medium rounded-br-none"
                  : "bg-slate-900 border border-slate-800 text-slate-200 rounded-bl-none"
              }`}
            >
              {m.role === "concierge" && (
                <div className="text-[10px] uppercase font-semibold mb-1 tracking-wider" style={{ color: hotel.themeColor }}>
                  Layane • {hotel.name}
                </div>
              )}
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl rounded-bl-none p-4 text-slate-400 text-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: hotel.themeColor }}></span>
              {t.thinking}
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </main>

      <footer className="bg-slate-900/90 border-t border-slate-800 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="max-w-4xl mx-auto flex gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.placeholder}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            style={{ backgroundColor: hotel.themeColor }}
            className="disabled:opacity-50 text-slate-950 font-semibold px-6 py-3 rounded-xl text-sm transition cursor-pointer"
          >
            {t.send}
          </button>
        </form>
      </footer>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 text-white p-6">Chargement...</div>}>
      <ConciergeChat />
    </Suspense>
  );
}