/* Einmalig (wg-v138): fehlende EN-Einträge der Kurzansicht in lang/en.json ergänzen; vorhandene bleiben unberührt */
import { readFileSync, writeFileSync } from 'fs';
const neu = {
  "Guten Morgen": "Good morning", "Hallo": "Hello", "Guten Abend": "Good evening",
  "Du schuldest {0}": "You owe {0}", "Du schuldest noch etwas": "You still owe something",
  "{0} schuldet dir": "{0} owes you", "Du bekommst noch Geld": "You are still owed money",
  "Alles ausgeglichen": "All settled up",
  "heute dran": "due today", "morgen": "tomorrow", "in {0} Tagen": "in {0} days",
  "+ {0} weitere fällig": "+ {0} more due", "überfällig": "overdue", "Nichts fällig": "Nothing due",
  "Liste ist leer": "List is empty", "Alles erledigt": "All done", "heute": "today", "Müll": "Waste",
  "Mein Saldo": "My balance", "Mein Putzdienst": "My chore", "Einkaufsliste": "Shopping list", "Offene Aufgaben": "Open tasks",
  "Kurzansicht": "Quick view", "Alles": "All", "Offline – letzter Stand": "Offline – last known state",
  "✨ Eine neue Version der App ist da.": "✨ A new version of the app is here.", "Jetzt neu laden": "Reload now",
  "Die WG in vier Kacheln:": "The flat in four tiles:", "⚡ Kurzansicht": "⚡ Quick view",
  "Vier große Kacheln: dein Saldo, dein Putzdienst, die Einkaufsliste und offene Aufgaben. Ideal als eigenes Symbol auf dem Home-Bildschirm.":
    "Four big tiles: your balance, your chore, the shopping list and open tasks. Ideal as its own icon on your home screen.",
  "Öffnen": "Open", "✓ Kopiert": "✓ Copied", "🔗 Link teilen": "🔗 Share link",
  "iPhone: Link in Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.": "iPhone: open the link in Safari → Share icon → “Add to Home Screen”.",
};
const f = new URL('../lang/en.json', import.meta.url);
const alt = JSON.parse(readFileSync(f, 'utf8'));
let n = 0;
for (const [k, v] of Object.entries(neu)) if (!(k in alt)) { alt[k] = v; n++; }
writeFileSync(f, JSON.stringify(alt, null, 1) + '\n');
console.log('ergänzt:', n, 'von', Object.keys(neu).length);
