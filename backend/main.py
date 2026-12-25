import os
import json
import re
from datetime import datetime
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import httpx

load_dotenv()

app = FastAPI(title="Layane — Hotel AI Concierge API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATA_FILE = "hotels_db.json"
tickets_db = []


class RoomItem(BaseModel):
    number: str
    active: bool = True


class HotelItem(BaseModel):
    id: str
    name: str
    city: str = "Casablanca"
    logo: str = ""
    themeColor: str = "#d4af37"
    description: str = ""
    wifiInfo: str = ""
    websiteUrl: str = ""
    knowledgeNotes: List[str] = []
    rooms: List[RoomItem] = []


class ChatRequest(BaseModel):
    hotel_id: str = "kenzi-tower"
    hotel_name: str = "Kenzi Tower Hotel"
    guest_message: str
    room_number: str = "304"


class TicketStatusUpdate(BaseModel):
    status: str


class ScrapeRequest(BaseModel):
    url: str


def default_hotels():
    return [
        {
            "id": "kenzi-tower",
            "name": "Kenzi Tower Hotel",
            "city": "Casablanca",
            "logo": "",
            "themeColor": "#d4af37",
            "description": "Hôtel 5 étoiles situé au Twin Center à Casablanca avec vue panoramique.",
            "wifiInfo": "Réseau 'Kenzi-Guest', accès direct gratuit.",
            "websiteUrl": "",
            "knowledgeNotes": [
                "Sky 28 : Bar panoramique au 28ème étage, 17h à 01h.",
                "Sensori Spa : 2ème étage, 09h à 21h.",
                "Réception & Room Service : Touche 0 ou 9.",
            ],
            "rooms": [{"number": str(i), "active": True} for i in range(101, 111)],
        },
        {
            "id": "royal-mansour",
            "name": "Royal Mansour",
            "city": "Marrakech",
            "logo": "",
            "themeColor": "#c5a880",
            "description": "Palace d'exception au cœur de la ville ocre.",
            "wifiInfo": "Réseau 'RM-Guest', mot de passe fourni à l'arrivée.",
            "websiteUrl": "",
            "knowledgeNotes": ["Spa Royal Mansour ouvert de 09h à 20h."],
            "rooms": [{"number": str(i), "active": True} for i in range(1, 11)],
        },
    ]


def load_hotels() -> List[dict]:
    if not os.path.exists(DATA_FILE):
        data = default_hotels()
        save_hotels(data)
        return data
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default_hotels()


def save_hotels(hotels: List[dict]):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(hotels, f, ensure_ascii=False, indent=2)


def get_hotel_by_id(hotel_id: str) -> Optional[dict]:
    hotels = load_hotels()
    for h in hotels:
        if h["id"] == hotel_id:
            return h
    return None


@app.get("/")
async def root():
    return {"status": "online", "service": "Layane Concierge API"}


@app.get("/api/hotels")
async def list_hotels():
    return {"hotels": load_hotels()}


@app.get("/api/hotels/{hotel_id}")
async def get_hotel(hotel_id: str):
    hotel = get_hotel_by_id(hotel_id)
    if not hotel:
        raise HTTPException(status_code=404, detail="Hôtel introuvable")
    return hotel


@app.post("/api/hotels")
async def create_hotel(hotel: HotelItem):
    hotels = load_hotels()
    if any(h["id"] == hotel.id for h in hotels):
        hotel.id = f"{hotel.id}-{int(datetime.now().timestamp())}"
    hotels.insert(0, hotel.model_dump())
    save_hotels(hotels)
    return {"success": True, "hotel": hotel.model_dump()}


@app.put("/api/hotels/{hotel_id}")
async def update_hotel(hotel_id: str, updated: HotelItem):
    hotels = load_hotels()
    for idx, h in enumerate(hotels):
        if h["id"] == hotel_id:
            hotels[idx] = updated.model_dump()
            save_hotels(hotels)
            return {"success": True, "hotel": hotels[idx]}
    raise HTTPException(status_code=404, detail="Hôtel introuvable")


@app.delete("/api/hotels/{hotel_id}")
async def delete_hotel(hotel_id: str):
    hotels = load_hotels()
    remaining = [h for h in hotels if h["id"] != hotel_id]
    save_hotels(remaining)
    return {"success": True}


@app.post("/api/scrape-hotel")
async def scrape_hotel_website(req: ScrapeRequest):
    url = req.url.strip()
    if not url.startswith("http"):
        url = f"https://{url}"
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            html = resp.text
        # Nettoyage simple du HTML pour récupérer un résumé exploitable
        html = re.sub(r"<(script|style).*?>.*?</\1>", " ", html, flags=re.S | re.I)
        text = re.sub(r"<[^>]+>", " ", html)
        text = re.sub(r"\s+", " ", text).strip()
        summary = text[:1200] + ("..." if len(text) > 1200 else "")
        return {"success": True, "url": url, "extracted_text": summary}
    except Exception as e:
        return {"success": False, "error": f"Impossible de lire ce lien ({str(e)})"}


def build_system_prompt(hotel: Optional[dict], fallback_name: str) -> str:
    name = hotel["name"] if hotel else fallback_name
    city = hotel.get("city", "") if hotel else ""
    desc = hotel.get("description", "") if hotel else ""
    wifi = hotel.get("wifiInfo", "") if hotel else ""
    notes = "\n".join(f"- {n}" for n in (hotel.get("knowledgeNotes", []) if hotel else []))

    return f"""
Tu es Layane, le Concierge Virtuel d'élite de l'établissement {name} ({city}).
Ton ton est courtois, raffiné et digne d'un hôtel 5 étoiles.
Tu réponds dans la langue du client (Français, Anglais, Arabe/Darija).

Description de l'hôtel : {desc}
Wi-Fi : {wifi}
Informations clés :
{notes}
"""


def detect_service_request(message: str, room: str, hotel_name: str):
    msg = message.lower()
    service_type = None
    priority = "NORMAL"

    if any(w in msg for w in ["fuite", "inondation", "panne", "bloque", "bloqué", "urgent", "malade", "docteur", "medecin", "secours", "emergency", "leak", "broken"]):
        service_type = "Maintenance Urgente / Sécurité"
        priority = "URGENT"
    elif any(w in msg for w in ["climatisation", "clim", "chauffage", "chaud", "froid", "ac", "air conditioning"]):
        service_type = "Technique / Climatisation"
        priority = "URGENT"
    elif any(w in msg for w in ["serviette", "towel", "oreiller", "pillow", "couverture", "blanket", "savon", "shampoing"]):
        service_type = "Gouvernante / Linge"
    elif any(w in msg for w in ["taxi", "aeroport", "airport", "bagage", "valise", "luggage", "chauffeur"]):
        service_type = "Conciergerie / Transport"
    elif any(w in msg for w in ["cafe", "petit dejeuner", "breakfast", "manger", "eau", "bouteille", "room service", "dinner"]):
        service_type = "Room Service"
    elif any(w in msg for w in ["reveil", "wake"]):
        service_type = "Réception / Réveil"

    if service_type:
        tickets_db.insert(0, {
            "id": len(tickets_db) + 1,
            "hotel": hotel_name,
            "room": room,
            "category": service_type,
            "request": message,
            "priority": priority,
            "status": "En attente",
            "time": datetime.now().strftime("%H:%M"),
            "timestamp": datetime.now().isoformat(),
        })


def get_fallback_reply(message: str, hotel: Optional[dict]) -> str:
    msg = message.lower()
    name = hotel["name"] if hotel else "notre hôtel"
    wifi = hotel.get("wifiInfo") if hotel else "Disponible à la réception."
    if "wifi" in msg or "wi-fi" in msg:
        return f"Informations Wi-Fi pour {name} : {wifi}"
    elif any(w in msg for w in ["serviette", "towel"]):
        return "Votre demande de linge supplémentaire a bien été transmise à la gouvernante d'étage."
    elif any(w in msg for w in ["fuite", "clim", "panne", "urgent"]):
        return "Votre signalement est pris en compte en priorité absolue. Notre équipe technique intervient immédiatement."
    notes = hotel.get("knowledgeNotes", []) if hotel else []
    if notes and any(w in msg for w in ["restaurant", "bar", "sky", "spa", "horaire"]):
        return f"Voici les informations de {name} : " + " | ".join(notes[:3])
    return f"Bienvenue à {name}. Je suis Layane, votre concierge virtuel. Comment puis-je vous aider ?"


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    hotel = get_hotel_by_id(req.hotel_id)
    hotel_name = hotel["name"] if hotel else req.hotel_name
    detect_service_request(req.guest_message, req.room_number, hotel_name)

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key or api_key.startswith("votre_"):
        return {"reply": get_fallback_reply(req.guest_message, hotel)}

    try:
        from openai import OpenAI
        client = OpenAI(api_key=api_key)
        response = client.chat.completions.create(
            model=os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
            messages=[
                {"role": "system", "content": build_system_prompt(hotel, hotel_name)},
                {"role": "user", "content": f"[Chambre {req.room_number}] : {req.guest_message}"},
            ],
            temperature=0.7,
            max_tokens=250,
        )
        return {"reply": response.choices[0].message.content}
    except Exception as e:
        print("Erreur LLM:", e)
        return {"reply": get_fallback_reply(req.guest_message, hotel)}


@app.get("/api/tickets")
async def get_tickets():
    return {"tickets": tickets_db}


@app.patch("/api/tickets/{ticket_id}")
async def update_ticket(ticket_id: int, update: TicketStatusUpdate):
    for t in tickets_db:
        if t["id"] == ticket_id:
            t["status"] = update.status
            return {"success": True, "ticket": t}
    return {"success": False, "error": "Not found"}