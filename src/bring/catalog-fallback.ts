// Eingebauter Grundstock des Bring!-Katalogs, damit die App auch ohne Netz
// die richtigen Symbole trifft. Die vollständige, aktuelle Fassung lädt der
// Server von https://web.getbring.com/locale/articles.de-DE.json
// Zuordnung übernommen aus bring-api (MIT-Lizenz, siehe NOTICE.md).

// Interner Name -> deutscher Name, wo beide verschieden sind
const DIFFERENT: Record<string, string> = {
  "Abfallsäcke": "Müllsäcke",
  "Baumnüsse": "Walnüsse",
  "Bouillon": "Brühe",
  "Chinese To Go": "Chinesisches Essen",
  "Creme fraiche": "Crème fraîche",
  "Duschmittel": "Duschgel",
  "Fischstäbli": "Fischstäbchen",
  "Fondue": "Fonduekäse",
  "Früchte": "Obst",
  "Früchte & Gemüse": "Obst & Gemüse",
  "Geschirrglanz": "Klarspüler",
  "Gipfeli": "Croissant",
  "Glacé": "Eis",
  "Griess": "Grieß",
  "Guetzli": "Plätzchen",
  "Haushaltspapier": "Küchenrolle",
  "Indian To Go": "Indisches Essen",
  "Italian To Go": "Italienisches Essen",
  "Kastanien": "Marroni",
  "Lattich": "Römersalat",
  "Lippenpomade": "Lippenpflege",
  "Mettigel": "Mett für Igel",
  "Müesli": "Müsli",
  "Pelati": "Dosentomaten",
  "Peperoncini": "Chili",
  "Pommes Chips": "Chips",
  "Poulet": "Hähnchen",
  "Pouletbrüstli": "Hähnchenbrust",
  "Raclette": "Raclettekäse",
  "Rahm": "Sahne",
  "Reibkäse": "Reibekäse",
  "Rindsgeschnetzeltes": "Rindergeschnetzeltes",
  "Samen": "Sämereien",
  "Soya Milch": "Sojamilch",
  "Soyasauce": "Sojasauce",
  "Süsskartoffeln": "Süßkartoffeln",
  "Thai To Go": "Thai Essen",
  "Vodka": "Wodka",
  "WC-Papier": "Toilettenpapier",
  "Watterondellen": "Wattepads",
  "Zucchetti": "Zucchini",
}

// Gleich lautende Artikel
const SAME = `Ahornsirup|Alufolie|Ananas|Anis|Apfelmus|Apfelsaft|Aprikosen|Artischocken|Aubergine|Aufbackbrötchen|Aufschnitt|
Avocado|Babynahrung|Backpapier|Backpulver|Bacon|Badreiniger|Baguette|Balsamico|Bananen|Basilikum|Basmatireis|
Batterien|BBQ Sauce|Beeren|Besteck|Bier|Binden|Birnen|Blauschimmelkäse|Blumen|Blumenerde|Blumenkohl|
Blätterteig|Bodylotion|Bohnen|Bratensauce|Bratwurst|Brezeln|Brie|Brokkoli|Brombeeren|Brot|Brötchen|Burrata|
Butter|Buttermilch|Camembert|Champignons|Cherrytomaten|Chicken Wings|Ciabatta|Cola|Cola Light|Conditioner|
Corn Flakes|Couscous|Cranberrys|Datteln|Deo|Dessert|Dill|Dinkelmehl|Dip|Dörrobst|Eier|Eistee|Energy Drink|
Erbsen|Erdbeeren|Erdnüsse|Essig|Essiggurken|Feigen|Fenchel|Feta|Feuchttücher|Fisch|Fleisch|Fleischwurst|
Frischhaltefolie|Frischkäse|Fruchtsaft|Frühlingszwiebeln|Garnelen|Gelee|Gemüse|Gemüse gefroren|Gemüsebrühe|
Geschenkpapier|Geschirrsalz|Geschirrtabs|Gesichtscreme|Getreideriegel|getrocknete Tomaten|Gin|Glasreiniger|
Glühbirne|Glühwein|Gnocchi|Gorgonzola|Gouda|Granatapfel|Grapefruit|Grillfleisch|Grüne Bohnen|Grünkohl|Gurke|
Haarspülung|Hackfleisch|Haferflocken|Hafermilch|Handcreme|Haselnüsse|Hefe|Heidelbeeren|Himbeeren|Holzkohle|
Honig|Hummus|Hundefutter|Hüttenkäse|Ingwer|Insektenschutzmittel|Joghurt|Kaffee|Kaffeebohnen|Kaffeekapseln|
Kaffeepads|Kaffeerahm|Kakao|Kaki|Kalbfleisch|Karotten|Kartoffeln|Kartoffelpüree|Kartoffelstock|Kassler|
Katzenfutter|Katzenstreu|Kaugummi|Kekse|Kerzen|Ketchup|Kichererbsen|Kidneybohnen|Kirschen|Kiwi|Knoblauch|
Knäckebrot|Knödel|Kochschinken|Kohl|Kohlrabi|Kokosmilch|Kokosnuss|Konfitüre|Koriander|Kosmetiktücher|Kräuter|
Kräuterbutter|Kuchen|Kuchenteig|Kurkuma|Käse|Kürbis|Lachs|Lamm|Lasagne|Lauch|Leberwurst|Lebkuchen|Limette|
Limonade|Linsen|Lorbeer|Magerquark|Mais|Majoran|Mandarinen|Mandelmilch|Mandelmus|Mandeln|Mango|Margarine|
Marmelade|Marzipan|Mascarpone|Maultaschen|Mayonnaise|Mehl|Melone|Milch|Mineralwasser|Mozzarella|Muffins|
Mundspülung|Muscheln|Möhren|Mückenschutz|Nektarine|Nelken|Nougatcreme|Nudeln|Nuss-Nougat-Creme|Nüsse|Oliven|
Olivenöl|Orange|Orangensaft|Oregano|Paniermehl|Papaya|Paprika|Paprikapulver|Parmesan|Passionsfrucht|
Pasta Sauce|Penne|Peperoni|Pesto|Petersilie|Pfanne|Pfeffer|Pfefferkörner|Pfefferminze|Pfirsich|Pflaster|
Pflaumen|Pilze|Pinienkerne|Pizza|Pizzateig|Pommes|Pommes Frites|Pop Corn|Prosecco|Pudding|Puddingpulver|
Puderzucker|Putzmittel|Quark|Radieschen|Rasierer|Rasierklingen|Rasierschaum|Ravioli|Reis|Rhabarber|Ricotta|
Rindfleisch|Risottoreis|Rohschinken|Rosinen|Rosmarin|Rote Bete|Rotwein|Rucola|Rum|Safran|Saft|Salami|Salat|
Salatsauce|Salbei|Salz|Salzstangen|Sardellen|Sauerkraut|Sauerrahm|Saure Sahne|Schinken|Schmand|Schmelzkäse|
Schmerzmittel|Schnaps|Schnittlauch|Schnitzel|Schokolade|Schwamm|Schweinefleisch|Seife|Sekt|Sellerie|
Semmelbrösel|Senf|Servietten|Shampoo|Silberzwiebeln|Sirup|Skyr|Smoothie|Snacks|Sonnencreme|Spaghetti|Spargel|
Speck|Speisestärke|Spinat|Sportgetränk|Spätzle|Spülmittel|Steak|Streichhölzer|Suppe|Suppengrün|Süssigkeiten|
Tampons|Taschentücher|Tee|Thunfisch|Thymian|Toast|Tofu|Toilettenreiniger|Tomaten|Tomatenmark|Tomatensauce|
Tonic Water|Torte|Tortellini|Tortilla Chips|Trauben|Vanille|Vanille Sauce|Vanillezucker|Vitamine|Waffeln|
Waschmittel|Wasser|Wassermelone|Wattestäbchen|WC-Reiniger|Weichspüler|Weintrauben|Weisswein|Whisky|Windeln|
Wurst|Zahnbürsten|Zahnpasta|Zahnseide|Zimt|Zitrone|Zucker|Zwieback|Zwiebeln|Äpfel|Öl`

export const FALLBACK_ARTICLES: Record<string, string> = {
  ...DIFFERENT,
  ...Object.fromEntries(SAME.replace(/\n/g, '').split('|').map((name) => [name, name])),
}
