// Abteilungen und Lebensmittel. Alles liegt in der App, es wird nichts im Internet nachgeschlagen.

// [id, Name, Kurzname für den Plan, Farbgruppe, Lebensmittel]
const DATA = [
  ['obst', 'Obst', 'Obst', 'frisch', 'Äpfel, Bananen, Birnen, Orangen, Mandarinen, Clementinen, Zitronen, Limetten, Trauben, Weintrauben, Erdbeeren, Himbeeren, Blaubeeren, Heidelbeeren, Brombeeren, Johannisbeeren, Beeren, Kiwis, Mangos, Ananas, Melone, Wassermelone, Pfirsiche, Nektarinen, Aprikosen, Pflaumen, Kirschen, Granatapfel, Grapefruit, Feigen, Datteln, Kokosnuss, Papaya, Maracuja, Obst, Rhabarber, Quitten, Litschis, Physalis, Mirabellen, Zwetschgen, Cranberries, Pink Lady, Pomelo, Kaki, Sharonfrüchte, Sternfrüchte, Kumquats, Pampelmuse, Passionsfrucht'],
  ['gemuese', 'Gemüse & Salat', 'Gemüse', 'frisch', 'Tomaten, Gurken, Paprika, Zwiebeln, Schalotten, Knoblauch, Kartoffeln, Süßkartoffeln, Möhren, Karotten, Zucchini, Auberginen, Brokkoli, Blumenkohl, Spinat, Salat, Eisbergsalat, Feldsalat, Rucola, Champignons, Pilze, Lauch, Porree, Frühlingszwiebeln, Lauchzwiebeln, Sellerie, Fenchel, Kohlrabi, Rotkohl, Weißkohl, Spitzkohl, Wirsing, Kohl, Grünkohl, Rosenkohl, Radieschen, Rettich, Rote Bete, Kürbis, Avocado, Ingwer, Chilischoten, Peperoni, Spargel, Pak Choi, Chinakohl, Suppengrün, Zuckerschoten, Petersilie, Basilikum, Schnittlauch, Koriander, Minze, Dill, Kräuter, Gemüse, Sprossen, Pastinaken, Mangold, Okraschoten, Topinambur, Kresse, Meerrettich, Brunnenkresse, Schwarzwurzeln, Steckrüben, Romanesco, Staudensellerie, Jalapeños, Pimientos, Pfifferlinge, Stangensellerie, Steinpilze, Chicorée, Bärlauch, Eisberg, Endivien, Butternut, Hokkaido, Radicchio, Zitronengras, Kohlrüben, Zuckererbsen, Lollo Rosso, Shiitake, Maiskolben, Daikon, Mairüben'],
  ['brot', 'Brot & Backwaren', 'Brot', 'brot', 'Brot, Brötchen, Toast, Toastbrot, Vollkornbrot, Baguette, Ciabatta, Fladenbrot, Croissants, Brezeln, Laugenstangen, Kuchen, Muffins, Donuts, Knäckebrot, Zwieback, Wraps, Tortillas, Pita, Aufbackbrötchen, Burger Buns, Hamburgerbrötchen, Sandwich, Simit, Bagels, Berliner, Hefezopf, Pumpernickel, Lahmacun, Baklava, Börek, Milchbrötchen, Tacos, Pide, Semmeln, Weißbrot, Weißbrotwürfel, Sandwichtoast, Naan, Naanbrot, Stollen, Christstollen, Nussecken, Rosinenstuten, Laugengebäck, Burrito, Torte, Cupcakes, Geburtstagstorte, Krapfen'],
  ['milch', 'Milch & Joghurt', 'Milch', 'kuehl', 'Milch, Vollmilch, H-Milch, Hafermilch, Haferdrink, Sojamilch, Mandelmilch, Butter, Margarine, Joghurt, Naturjoghurt, Quark, Skyr, Sahne, Schlagsahne, Saure Sahne, Schmand, Crème fraîche, Buttermilch, Kefir, Ayran, Pudding, Milchreis, Kochsahne, Cuisine, Kakaodrink, Mascarpone, Lätta, Rama, Actimel, Activia, Müllermilch, Fruchtzwerge, Kaffeesahne, Kondensmilch, Molke, Grießbrei, Creme fresh, Kerrygold, Sauerrahm, Mandeldrink, Creme double, Kakao Drink, Rote Grütze, Vanillepudding, Schokopudding, Sojadrink, Reisdrink'],
  ['kaese', 'Käse', 'Käse', 'kuehl', 'Käse, Gouda, Emmentaler, Mozzarella, Parmesan, Feta, Hirtenkäse, Schafskäse, Frischkäse, Reibekäse, Camembert, Brie, Cheddar, Halloumi, Ricotta, Hüttenkäse, Körniger Frischkäse, Ziegenkäse, Grana Padano, Bergkäse, Grillkäse, Philadelphia, Babybel, Raclette, Gorgonzola, Manchego, Pecorino, Harzer, Pizzakäse, Burrata, Leerdammer, Edamer, Gruyère, Tilsiter, Parmigiano, Maasdamer, Appenzeller, Roquefort'],
  ['wurst', 'Wurst & Aufschnitt', 'Wurst', 'fleisch', 'Wurst, Salami, Schinken, Aufschnitt, Leberwurst, Würstchen, Wiener, Bratwurst, Speck, Bacon, Mortadella, Sucuk, Lyoner, Leberkäse, Putenbrust, Kochschinken, Speckwürfel, Schinkenwürfel, Teewurst, Chorizo, Kabanossi, Cabanossi, Pancetta, Parmaschinken, Landjäger, Prosciutto, Mett, Serrano, Corned Beef, Hotdog'],
  ['fleisch', 'Fleisch & Geflügel', 'Fleisch', 'fleisch', 'Fleisch, Hackfleisch, Rinderhack, Rinderhackfleisch, Hähnchen, Hähnchenbrust, Hähnchenbrustfilet, Hühnchen, Huhn, Pute, Putenschnitzel, Steak, Rindfleisch, Schwein, Schweinefilet, Schnitzel, Gulasch, Lamm, Lammfleisch, Hack, Geflügel, Köfte, Kotelett, Filet, Hähnchenschenkel, Suppenhuhn, Rind, Ente, Gans, Wild, Frikadellen, Cevapcici, Cordon Bleu, Rouladen, Spareribs, Kassler, Hackbällchen, Rinderbraten, Schweinebraten, Braten, Geschnetzeltes, Entenbrust, Chicken Wings, Döner, Gyros, Beinscheiben, Lammkeule, Tafelspitz, Patties, Rippchen'],
  ['fisch', 'Fisch', 'Fisch', 'fleisch', 'Fisch, Lachs, Räucherlachs, Forelle, Garnelen, Kabeljau, Seelachs, Matjes, Hering, Dorade, Lachsfilet, Krabben, Sushi, Surimi, Scampi, Muscheln, Tintenfisch, Zander, Pangasius, Thunfischsteak, Shrimps, Tilapia, Makrele, Heilbutt, Schollen, Fischfilet, Calamari, Rollmops, Thunfisch frisch, Kabeljaufilet, Heringsfilet, Flusskrebse, Austern, Krebs, Algen'],
  ['eier', 'Eier', 'Eier', 'kuehl', 'Eier, Ei, Bio-Eier, Freilandeier'],
  ['kuehl', 'Kühlregal & Veggie', 'Kühlregal', 'kuehl', 'Tofu, Räuchertofu, Hummus, Tzatziki, Antipasti, Pizzateig, Blätterteig, Gnocchi, Schupfnudeln, Tortellini, Ravioli, Spätzle, Maultaschen, Kartoffelsalat, Nudelsalat, Krautsalat, Hefeteig, Filoteig, Yufka, Vegane Schnitzel, Veggie Burger, Pesto frisch, Frische Pasta, Flammkuchenteig, Guacamole, Falafel, Seitan, Tempeh, Kimchi, Miso, Eiersalat, Fleischsalat'],
  ['tk', 'Tiefkühl & Eis', 'Tiefkühl', 'eis', 'Pizza, Tiefkühlpizza, Pommes, Fischstäbchen, Eis, Speiseeis, Eiscreme, Eiswürfel, Kroketten, Rahmspinat, Blattspinat, Lasagne, Tiefkühlgemüse, Tiefkühlbeeren, Chicken Nuggets, Nuggets, Wedges, Rösti, Buttergemüse, Edamame, Himbeereis, Erdbeereis, Magnum, Schlemmerfilet, Kartoffelpuffer, Frühlingsrollen, Wassereis'],
  ['pasta', 'Nudeln, Reis & Hülsenfrüchte', 'Nudeln', 'trocken', 'Nudeln, Spaghetti, Penne, Fusilli, Pasta, Farfalle, Rigatoni, Tagliatelle, Lasagneplatten, Makkaroni, Reis, Basmatireis, Risottoreis, Couscous, Bulgur, Quinoa, Linsen, Rote Linsen, Hirse, Polenta, Grieß, Glasnudeln, Reisnudeln, Mie-Nudeln, Kartoffelpüree, Orzo, Miracoli, Udon, Ramen, Cannelloni, Freekeh, Amaranth, Barilla, Dinkel, Hafer, Nori, Lasagneblätter, Knödel, Kartoffelknödel, Semmelknödel, Buchweizen, Milchreis Rundkorn, Tortiglioni, Linguine, Gnocchetti, Spirelli'],
  ['konserven', 'Konserven & Fertiggerichte', 'Konserven', 'trocken', 'Gehackte Tomaten, Passierte Tomaten, Stückige Tomaten, Geschälte Tomaten, Dosentomaten, Tomatenmark, Mais, Kidneybohnen, Kichererbsen, Bohnen, Weiße Bohnen, Baked Beans, Erbsen, Thunfisch, Kokosmilch, Oliven, Gewürzgurken, Essiggurken, Saure Gurken, Sauerkraut, Suppe, Instantnudeln, Kapern, Getrocknete Tomaten, Artischocken, Sardinen, Apfelmus, Apfelrotkohl, Eintopf, Maiskölbchen, Pizzatomaten, Cornichons, Silberzwiebeln, Schattenmorellen, Kokosnussmilch, Sardellen, Thunfisch in Öl, Eingelegte Gurken, Chili con Carne, Fertiggericht, Mikrowellengericht'],
  ['saucen', 'Öl, Essig & Soßen', 'Öl, Soßen', 'trocken', 'Öl, Olivenöl, Sonnenblumenöl, Rapsöl, Sesamöl, Kokosöl, Essig, Balsamico, Balsamicoessig, Ketchup, Mayonnaise, Mayo, Senf, Soße, Sauce, Sojasauce, Pesto, Currypaste, Sriracha, Tahini, Remoulade, Dressing, Salatdressing, Harissa, Worcestersauce, Paprikamark, Ajvar, Maggi, Tabasco, Aioli, Sambal Oelek, Teriyakisauce, Wasabi, Bratöl, Fett, Butterschmalz, Condimento Bianco, Frittieröl, Speiseöl, Pflanzenöl, Leinöl, Erdnussöl, Walnussöl, Avocadoöl, Chiliöl, Trüffelöl, Sauce Hollandaise, Hollandaise, Bolognese, Balsamico Creme, Vanillesoße'],
  ['gewuerze', 'Gewürze & Brühe', 'Gewürze', 'trocken', 'Salz, Pfeffer, Paprikapulver, Curry, Currypulver, Kreuzkümmel, Kümmel, Kurkuma, Oregano, Thymian, Rosmarin, Zimt, Muskatnuss, Muskat, Lorbeerblätter, Chiliflocken, Chilipulver, Gemüsebrühe, Brühe, Hühnerbrühe, Rinderbrühe, Knoblauchpulver, Zwiebelpulver, Garam Masala, Sumach, Gewürze, Majoran, Pul Biber, Kräuter der Provence, Italienische Kräuter, Nelken, Fond, Salbei, Kardamom, Safran, Anis, Estragon, Wacholderbeeren, Piment, Cayennepfeffer, Bohnenkraut, Fleur de Sel, Chili, Brühwürfel, Lorbeer, Zimtstangen, Zwiebelgranulat, Knoblauchgranulat, Ras el Hanout, Senfkörner, Salatkräuter, Sojagranulat, Bouillon'],
  ['backen', 'Backzutaten', 'Backen', 'trocken', 'Mehl, Zucker, Puderzucker, Brauner Zucker, Vanillezucker, Vanillinzucker, Backpulver, Hefe, Trockenhefe, Speisestärke, Stärke, Natron, Kakao, Backkakao, Gemahlene Mandeln, Gemahlene Haselnüsse, Kuvertüre, Schokotropfen, Paniermehl, Semmelbrösel, Gelatine, Puddingpulver, Kokosraspeln, Mandeln, Backmischung, Vanilleextrakt, Vanilleschote, Tortenguss, Sahnesteif, Süßstoff, Pinienkerne, Sesam, Agavendicksaft, Rosinen, Kandis, Malz, Marzipan, Mohn, Zitronat, Zuckerrübensirup, Vanille, Oblaten, Sauerteig, Sauerteig-Extrakt, Lebensmittelfarbe, Lebensmittelfarbpaste, Weinstein, Mandelstifte, Backaroma, Streusel, Schokostreusel, Kokosflocken, Agar Agar, Tortenboden, Panko, Zitronensäure, Stevia, Eiweißpulver, Hirschhornsalz'],
  ['muesli', 'Müsli & Aufstriche', 'Müsli', 'brot', 'Müsli, Haferflocken, Cornflakes, Cerealien, Granola, Marmelade, Konfitüre, Honig, Nutella, Nussnougatcreme, Erdnussbutter, Erdnussmus, Mandelmus, Leinsamen, Chiasamen, Aufstrich, Ahornsirup, Porridge, Schokocreme, Nuss-Nougat-Creme, Flohsamenschalen, Haferkleie, Pflaumenmus, Cashewmus, Dinkelflocken'],
  ['kaffee', 'Kaffee & Tee', 'Kaffee', 'brot', 'Kaffee, Kaffeebohnen, Espresso, Kaffeepads, Kaffeekapseln, Tee, Schwarztee, Grüner Tee, Kamillentee, Filtertüten, Kaffeefilter, Cappuccino, Kakaopulver, Matcha, Espressobohnen, Trinkschokolade, Earl Grey, Senseo Pads'],
  ['suess', 'Süßwaren & Kekse', 'Süßes', 'suess', 'Schokolade, Kekse, Gummibärchen, Bonbons, Pralinen, Kaugummi, Schokoriegel, Müsliriegel, Waffeln, Lebkuchen, Butterkekse, Löffelbiskuits, Süßigkeiten, Marshmallows, Lakritz, Riegel, Mars, Snickers, Twix, Bounty, Milka, Ritter Sport, Haribo, Knoppers, Duplo, Hanuta, Toffifee, Überraschungseier, Halva, Nougat, Karamell, Ferrero, Weingummi, Fruchtgummi, Spekulatius, Schokolinsen, KitKat, Oreo, Schokoküsse, Lutscher, Dominosteine, Pfefferminzbonbons, Lolli, Osterei, Osterhase'],
  ['snacks', 'Chips & Nüsse', 'Snacks', 'suess', 'Chips, Nüsse, Erdnüsse, Cashews, Walnüsse, Haselnüsse, Pistazien, Studentenfutter, Salzstangen, Popcorn, Cracker, Flips, Nachos, Tortilla Chips, Sonnenblumenkerne, Kürbiskerne, Reiswaffeln, Pringles, Erdnussflips, Macadamia, Salzbrezeln, Nussmischung, Trockenfrüchte, Trail Mix, Käsestangen, Maronen, Esskastanien'],
  ['wasser', 'Wasser & Softdrinks', 'Wasser', 'getraenk', 'Wasser, Mineralwasser, Sprudel, Cola, Limonade, Limo, Fanta, Sprite, Eistee, Energydrink, Energy Drink, Schorle, Apfelschorle, Tonic, Tonic Water, Ginger Ale, Mate, Getränke, Stilles Wasser, Red Bull, Pepsi, Coca Cola, Mezzo Mix, Bitter Lemon, Spezi, Club Mate, Malzbier, Kombucha, Volvic, Bionade, Fassbrause, Ice Tea, Schweppes, Monster Energy, Gerolsteiner, Bubble Tea, Softdrink'],
  ['saft', 'Säfte', 'Säfte', 'getraenk', 'Saft, Orangensaft, Apfelsaft, Multivitaminsaft, Zitronensaft, Limettensaft, Smoothie, Sirup, Nektar, Traubensaft, Capri Sonne, Capri Sun, Trinkpäckchen'],
  ['alkohol', 'Bier, Wein & Spirituosen', 'Bier, Wein', 'getraenk', 'Bier, Wein, Rotwein, Weißwein, Weisswein, Sekt, Prosecco, Rum, Vodka, Wodka, Gin, Whisky, Aperol, Radler, Weizenbier, Pils, Likör, Champagner, Glühwein, Tequila, Cognac, Grappa, Whiskey, Cidre, Bowle, Korn, Pilsener, Hefeweizen, Rosé, Jägermeister, Campari, Kölsch, Martini, Baileys, Ouzo, Raki, Schnaps, Apfelwein, Weinbrand, Spirituosen, Grauburgunder, Riesling, Merlot, Cocktail'],
  ['drogerie', 'Drogerie', 'Drogerie', 'haushalt', 'Shampoo, Duschgel, Zahnpasta, Zahnbürste, Seife, Deo, Creme, Handcreme, Sonnencreme, Rasierer, Rasierklingen, Taschentücher, Wattestäbchen, Wattepads, Tampons, Binden, Spülung, Pflaster, Mundspülung, Zahnseide, Kosmetiktücher, Haargel, Slipeinlagen, Nivea, Labello, Tempo, Kondome, Nagellack, Abschminktücher, Ohrstöpsel, Bodylotion, Salbe, Balea, Medikamente, Kosmetik, Haarspray, Deospray, Rasierschaum, Make-up, Make-up-Entferner, Mundwasser, Ibuprofen, Tabletten, Abschminkpads, Haarfarbe, Lippenstift, Lippenpflege, Desinfektionsmittel, Körperlotion, Mascara, Vitamin C, Rasiergel, Haarwachs, Nasenspray, Gesichtsmaske, Parfum, Verband, Vitamine, Einlegesohlen'],
  ['haushalt', 'Haushalt & Putzen', 'Haushalt', 'haushalt', 'Toilettenpapier, Klopapier, Küchenrolle, Küchenpapier, Spülmittel, Waschmittel, Weichspüler, Müllbeutel, Müllsäcke, Alufolie, Frischhaltefolie, Backpapier, Schwämme, Spülmaschinentabs, Putzmittel, Allzweckreiniger, Glasreiniger, Badreiniger, WC-Reiniger, Servietten, Batterien, Gefrierbeutel, Kerzen, Streichhölzer, Feuerzeug, Klarspüler, Regeneriersalz, Spülmaschinensalz, Entkalker, Putzlappen, Handschuhe, Grillkohle, Glühbirnen, Zewa, Persil, Ariel, Lenor, Pril, Fairy, Domestos, Calgon, Somat, Essigessenz, Bleichmittel, Staubsaugerbeutel, Kleber, Eimer, Besen, Lampe, Topf, Pfanne, Papier, Klebeband, Dosenöffner, Reiniger, Abfallbeutel, Spültabs, Geschirrtabs, Geschirrspültabs, WC-Steine, Teelichter, Tücher, Muffinförmchen, Strohhalme, Zahnstocher, Pappteller, Grillanzünder, Wischmopp, Butterbrottüten, Raumspray, Fleckenentferner, Insektenspray, Spülbürste, Mülltüten, Waschpulver, Klobürste, Brottüten, Haushaltsrolle, Trinkbecher, Besteck, Teller, Geschirr'],
  ['baby', 'Baby', 'Baby', 'haushalt', 'Windeln, Feuchttücher, Babybrei, Babynahrung, Babymilch, Brei, Gläschen, Pampers, Schnuller, Milchpulver, Folgemilch, Pre Milch, Pre Nahrung, Babyöl, Babytee, Wickelunterlagen, Babyflasche'],
  ['tier', 'Tierbedarf', 'Tier', 'haushalt', 'Katzenfutter, Hundefutter, Katzenstreu, Leckerlis, Tierfutter, Hundeleckerli, Vogelfutter, Whiskas, Sheba, Pedigree, Felix, Katzenmilch, Futter, Trockenfutter, Fischfutter, Hundesnacks, Katzensnacks, Hundekotbeutel, Hundeknochen, Kaustangen, Heu, Vogelsand, Einstreu'],
  ['aktion', 'Aktionsware', 'Aktion', 'haushalt', 'Aktionsware, Blumen, Zeitung, Geschenkpapier, Socken, Kabel, Stifte, Schrauben, Spielzeug, Geburtstagskarte, Briefmarken, Gutschein, Buch, Blumenerde, Rosen, Tulpen, Zeitschriften, Geburtstagskerzen, Kugelschreiber, Briefumschläge, Geschenkband, Schreibblock, Zimmerpflanzen, Glückwunschkarte, Einkaufstasche, Geschenk, Blumenstrauß, Heft, Kleidung, T-Shirt, Schuhe, Schnürsenkel, Ladegerät, Kuscheltier, Luftballons, Partydeko, Schlüssel, Werkzeug, Hammer, Autozubehör, Fahrradzubehör'],
];

export const CATS = DATA.map(([id, name, short, group]) => ({ id, name, short, group }));
/** Nachschlagetabelle ohne geerbte Einträge, sonst fände „constructor“ eine Funktion statt nichts */
export const table = entries => Object.assign(Object.create(null), Object.fromEntries(entries));
export const CAT = table(CATS.map(c => [c.id, c]));

const fold = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Ein- und Mehrzahl sollen zusammenfallen: Tomate/Tomaten, Apfel/Äpfel, Nuss/Nüsse
const stem = w => {
  if (w === 'eier') return 'ei';
  if (w.length < 5) return w;
  return w.replace(/(en|n|(?<!e)e|(?<!s|ei|ai)s)$/, '');
};

export const words = name => fold(name).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
export const keyOf = name => words(name).map(stem).join(' ');

const single = new Map();
const phrases = [];
export const PRODUCTS = [];
for (const [id, , , , list] of DATA) {
  for (const name of list.split(', ')) {
    const key = keyOf(name);
    PRODUCTS.push({ name, key, cat: id, plain: fold(name) });
    if (key.includes(' ')) phrases.push([key, id]);
    else if (!single.has(key)) single.set(key, id);
  }
}
phrases.sort((a, b) => b[0].length - a[0].length);
export const isKnown = name => {
  const key = keyOf(name);
  return single.has(key) || phrases.some(([p]) => p === key);
};

const FLAVOURED = new Set(['Joghurt', 'Skyr', 'Quark', 'Pudding', 'Eistee', 'Tee', 'Schorle', 'Saft', 'Smoothie', 'Chips', 'Schokolade', 'Bonbons', 'Marmelade', 'Konfitüre', 'Sirup', 'Limonade', 'Spülmittel', 'Seife'].map(keyOf));

const longest = (word, test, min, known) => {
  let best = null;
  for (const [key, id] of known) {
    if ((key.length >= min || key === 'tee' || key === 'eis') && (!best || key.length > best[0].length) && test(word, key)) best = [key, id];
  }
  return best && best[1];
};

/**
 * Ordnet einen Namen einer Abteilung zu. learned: eigene Korrekturen, haben immer Vorrang.
 * strict: nur sichere Treffer, also nicht allein nach dem Wortanfang
 */
export function classify(name, learned = {}, unit = '', strict = false) {
  const key = keyOf(name);
  if (!key) return null;
  if (Object.hasOwn(learned, key)) return learned[key];
  const list = key.split(' ');
  if (/^(tk|tiefkuhl|tiefgekuhlt|tiefgefror|gefror)/.test(key) || list.includes('tk')) return 'tk';
  const hit = phrases.find(([p]) => ` ${key} `.includes(` ${p} `));
  // „Joghurt Erdbeere“ und „Chips Paprika“: Das hintere Wort ist nur die Sorte
  if (!hit && list.length > 1 && FLAVOURED.has(list[0])) return single.get(list[0]);
  const id = hit ? hit[1] : matchWords(list, strict, single, words(name));
  const is = (...w) => w.some(x => list.includes(x));
  if (['fleisch', 'wurst'].includes(id) && /^veg(an|etar|gie)/.test(key)) return 'kuehl';
  if (id === 'gemuese' && is('gemahl', 'getrocknet', 'gerebelt', 'edelsuss', 'rosenscharf')) return 'gewuerze';
  if (id === 'gemuese' && is('tomat') && is('passiert', 'gehackt', 'stuckig', 'geschalt')) return 'konserven';
  if (id === 'snacks' && is('gemahl', 'gehackt')) return 'backen';
  // „1 Dose Mais“ steht nicht beim frischen Gemüse
  if ((unit === 'Dose' || list.includes('dose')) && ['gemuese', 'obst', 'pasta', 'fisch', 'kuehl'].includes(id)) return 'konserven';
  return id;
}

/**
 * Ordnet Wörter über ihr Ende zu. known: Nachschlagetabelle von Schlüssel auf Kennung, für Abteilungen wie für Bilder.
 * full: dieselben Wörter ungekürzt. Kurze Wörter behalten in der Tabelle ihre Endung, deshalb endet „scheibenkas“ nicht auf „kase“.
 */
export function matchWords(list, strict = false, known = single, full = list) {
  const back = [...list].reverse(); const whole = [...full].reverse();
  for (const w of back) if (known.has(w)) return known.get(w);
  // Im Deutschen entscheidet das Wortende: Apfelsaft ist Saft, Kirschtomaten sind Tomaten
  for (const [i, w] of back.entries()) { const id = longest(w, (a, k) => a.endsWith(k) || (k.length === 4 && !!whole[i]?.endsWith(k)), 4, known); if (id) return id; }
  if (!strict) for (const w of back) { const id = longest(w, (a, k) => a.startsWith(k), 5, known); if (id) return id; }
  return null;
}

/** Vorschläge beim Tippen: eigene Artikel zuerst, dann der Katalog. */
export function suggest(text, own = [], limit = 6) {
  const q = fold(text.trim());
  if (!q) return [];
  const seen = new Set();
  const out = [];
  const add = name => {
    const key = keyOf(name);
    if (!seen.has(key) && out.length < limit) { seen.add(key); out.push(name); }
  };
  own.filter(n => fold(n).startsWith(q)).forEach(add);
  const starts = PRODUCTS.filter(p => p.plain.startsWith(q)).sort((a, b) => a.name.length - b.name.length);
  starts.forEach(p => add(p.name));
  if (q.length > 2) PRODUCTS.filter(p => p.plain.includes(q)).forEach(p => add(p.name));
  return out;
}

/**
 * In welchen Abteilungen steht das Gesuchte? Map von Kennung auf den gefundenen Artikel.
 * Ein bekannter Artikel führt nur zu seiner Abteilung, „Zucker“ also nicht auch zu den Zuckerschoten.
 */
export function catsWith(text, learned = {}) {
  const q = fold(text.trim()); const out = new Map();
  if (q.length < 2) return out;
  const own = Object.hasOwn(learned, keyOf(text));
  if (!own && !isKnown(text)) PRODUCTS.filter(p => p.plain.startsWith(q)).sort((a, b) => a.name.length - b.name.length).forEach(p => { if (!out.has(p.cat)) out.set(p.cat, p.name); });
  const id = !out.size && classify(text, learned, '', true);
  if (id) out.set(id, PRODUCTS.find(p => p.key === keyOf(text))?.name || text.trim());
  return out;
}
