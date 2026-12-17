import { useState } from "react";
import { Routes, Route, NavLink } from "react-router-dom";
import ImportModal from "./components/ImportModal";
import CollectionValue from "./components/CollectionValue";
import SearchPage from "./pages/SearchPage";
import CardArtsPage from "./pages/CardArtsPage";
import AddCardPage from "./pages/AddCardPage";
import CollectionPage from "./pages/CollectionPage";
import DecksPage from "./pages/DecksPage";

export default function App() {
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="bg-mtg-surface border-b border-white/10 px-6 py-3 flex items-center gap-6">
        <span className="text-mtg-gold font-bold text-lg tracking-wide">MTG Collection</span>
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            isActive ? "text-mtg-accent font-semibold" : "text-mtg-muted hover:text-mtg-text transition-colors"
          }
        >
          Search
        </NavLink>
        <NavLink
          to="/collection"
          className={({ isActive }) =>
            isActive ? "text-mtg-accent font-semibold" : "text-mtg-muted hover:text-mtg-text transition-colors"
          }
        >
          Collection
        </NavLink>
        <NavLink
          to="/decks"
          className={({ isActive }) =>
            isActive ? "text-mtg-accent font-semibold" : "text-mtg-muted hover:text-mtg-text transition-colors"
          }
        >
          Decks
        </NavLink>
        <div className="ml-auto flex items-center gap-4">
          <CollectionValue />
          <button onClick={() => setImportOpen(true)} className="btn-secondary text-sm py-1.5 px-4">
            Import
          </button>
        </div>
      </nav>

      {importOpen && <ImportModal onClose={() => setImportOpen(false)} />}

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/card-arts" element={<CardArtsPage />} />
          <Route path="/add-card" element={<AddCardPage />} />
          <Route path="/collection" element={<CollectionPage />} />
          <Route path="/decks" element={<DecksPage />} />
        </Routes>
      </main>
    </div>
  );
}
