from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import migrations
from database import Base, engine
from routers import cards, decks, imports, locations, scryfall

Base.metadata.create_all(bind=engine)
migrations.run(engine)

app = FastAPI(title="MTG Collection Home", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tailscale network — open to all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(cards.router, prefix="/api/v1")
app.include_router(decks.router, prefix="/api/v1")
app.include_router(locations.router, prefix="/api/v1")
app.include_router(scryfall.router, prefix="/api/v1")
app.include_router(imports.router, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "ok"}
