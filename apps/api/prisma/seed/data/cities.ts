// Seed cities (docs/DATABASE_DESIGN.md §13). Coordinates are approximate city centres and
// coverage boxes for the demo; verify against OpenStreetMap before production use.
import type { CityGrammar } from "@mojgrad/shared";

export interface SeedUnit {
  slug: string;
  name: string;
  type: "MUNICIPALITY" | "LOCAL_COMMUNITY";
  lat: number;
  lng: number;
  /** Local communities may belong to a municipality (Sarajevo). */
  parent?: string;
}

export interface SeedCity {
  slug: string;
  code: string;
  kind: "CITY" | "DISTRICT";
  name: string;
  grammar: CityGrammar;
  description: string;
  center: [number, number];
  zoom: number;
  bbox: [number, number, number, number]; // minLat, minLng, maxLat, maxLng
  units: SeedUnit[];
  /** Curated streets used for demo addresses (real public street names, fictional problems). */
  streets: string[];
}

export const SEED_CITIES: SeedCity[] = [
  {
    slug: "sarajevo",
    code: "SA",
    kind: "CITY",
    name: "Sarajevo",
    grammar: { nom: "Sarajevo", gen: "Sarajeva", acc: "Sarajevo", loc: "Sarajevu", gender: "n" },
    description: "Glavni grad Bosne i Hercegovine, smješten u kotlini rijeke Miljacke. Grad Sarajevo čine četiri općine: Centar, Stari Grad, Novo Sarajevo i Novi Grad.",
    center: [43.8563, 18.4131],
    zoom: 13,
    bbox: [43.8, 18.25, 43.9, 18.48],
    units: [
      { slug: "centar", name: "Centar", type: "MUNICIPALITY", lat: 43.859, lng: 18.413 },
      { slug: "stari-grad", name: "Stari Grad", type: "MUNICIPALITY", lat: 43.859, lng: 18.431 },
      { slug: "novo-sarajevo", name: "Novo Sarajevo", type: "MUNICIPALITY", lat: 43.848, lng: 18.388 },
      { slug: "novi-grad", name: "Novi Grad", type: "MUNICIPALITY", lat: 43.845, lng: 18.34 },
      { slug: "kosevo", name: "Koševo", type: "LOCAL_COMMUNITY", parent: "centar", lat: 43.87, lng: 18.408 },
      { slug: "marijin-dvor", name: "Marijin Dvor", type: "LOCAL_COMMUNITY", parent: "centar", lat: 43.855, lng: 18.405 },
      { slug: "ciglane", name: "Ciglane", type: "LOCAL_COMMUNITY", parent: "centar", lat: 43.865, lng: 18.415 },
      { slug: "bascarsija", name: "Baščaršija", type: "LOCAL_COMMUNITY", parent: "stari-grad", lat: 43.8597, lng: 18.4313 },
      { slug: "vratnik", name: "Vratnik", type: "LOCAL_COMMUNITY", parent: "stari-grad", lat: 43.863, lng: 18.439 },
      { slug: "bistrik", name: "Bistrik", type: "LOCAL_COMMUNITY", parent: "stari-grad", lat: 43.856, lng: 18.43 },
      { slug: "grbavica", name: "Grbavica", type: "LOCAL_COMMUNITY", parent: "novo-sarajevo", lat: 43.849, lng: 18.395 },
      { slug: "pofalici", name: "Pofalići", type: "LOCAL_COMMUNITY", parent: "novo-sarajevo", lat: 43.856, lng: 18.385 },
      { slug: "hrasno", name: "Hrasno", type: "LOCAL_COMMUNITY", parent: "novo-sarajevo", lat: 43.845, lng: 18.375 },
      { slug: "alipasino-polje", name: "Alipašino Polje", type: "LOCAL_COMMUNITY", parent: "novi-grad", lat: 43.846, lng: 18.348 },
      { slug: "otoka", name: "Otoka", type: "LOCAL_COMMUNITY", parent: "novi-grad", lat: 43.849, lng: 18.365 },
      { slug: "dobrinja", name: "Dobrinja", type: "LOCAL_COMMUNITY", parent: "novi-grad", lat: 43.833, lng: 18.346 },
      { slug: "mojmilo", name: "Mojmilo", type: "LOCAL_COMMUNITY", parent: "novi-grad", lat: 43.84, lng: 18.355 },
    ],
    streets: ["Zmaja od Bosne", "Ferhadija", "Maršala Tita", "Titova", "Grbavička", "Kranjčevićeva", "Džemala Bijedića", "Hamze Hume", "Patriotske lige", "Kemala Kapetanovića", "Bulevar Meše Selimovića", "Safeta Hadžića", "Koševo", "Branilaca Sarajeva", "Hamdije Kreševljakovića"],
  },
  {
    slug: "tuzla",
    code: "TZ",
    kind: "CITY",
    name: "Tuzla",
    grammar: { nom: "Tuzla", gen: "Tuzle", acc: "Tuzlu", loc: "Tuzli", gender: "f" },
    description: "Grad na sjeveroistoku Bosne i Hercegovine, poznat po solnim jezerima i univerzitetskom životu.",
    center: [44.5384, 18.6671],
    zoom: 13,
    bbox: [44.49, 18.58, 44.58, 18.75],
    units: [
      { slug: "slatina", name: "Slatina", type: "LOCAL_COMMUNITY", lat: 44.542, lng: 18.672 },
      { slug: "kreka", name: "Kreka", type: "LOCAL_COMMUNITY", lat: 44.53, lng: 18.69 },
      { slug: "sjenjak", name: "Sjenjak", type: "LOCAL_COMMUNITY", lat: 44.536, lng: 18.658 },
      { slug: "gradina", name: "Gradina", type: "LOCAL_COMMUNITY", lat: 44.542, lng: 18.66 },
      { slug: "batva", name: "Batva", type: "LOCAL_COMMUNITY", lat: 44.544, lng: 18.682 },
      { slug: "miladije", name: "Miladije", type: "LOCAL_COMMUNITY", lat: 44.525, lng: 18.65 },
      { slug: "simin-han", name: "Simin Han", type: "LOCAL_COMMUNITY", lat: 44.545, lng: 18.74 },
    ],
    streets: ["Maršala Tita", "Turalibegova", "Bosne Srebrene", "Armije BiH", "Univerzitetska", "Rudarska", "Hasana Kikića", "Albina Herljevića", "Stupine"],
  },
  {
    slug: "banja-luka",
    code: "BL",
    kind: "CITY",
    name: "Banja Luka",
    grammar: { nom: "Banja Luka", gen: "Banje Luke", acc: "Banju Luku", loc: "Banjoj Luci", gender: "f" },
    description: "Grad na rijeci Vrbas, administrativni centar Republike Srpske i jedan od najvećih gradova u zemlji.",
    center: [44.7722, 17.191],
    zoom: 13,
    bbox: [44.7, 17.1, 44.84, 17.3],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.7722, lng: 17.191 },
      { slug: "borik", name: "Borik", type: "LOCAL_COMMUNITY", lat: 44.779, lng: 17.209 },
      { slug: "starcevica", name: "Starčevica", type: "LOCAL_COMMUNITY", lat: 44.762, lng: 17.193 },
      { slug: "obilicevo", name: "Obilićevo", type: "LOCAL_COMMUNITY", lat: 44.792, lng: 17.185 },
      { slug: "laus", name: "Lauš", type: "LOCAL_COMMUNITY", lat: 44.788, lng: 17.228 },
      { slug: "paprikovac", name: "Paprikovac", type: "LOCAL_COMMUNITY", lat: 44.77, lng: 17.178 },
      { slug: "nova-varos", name: "Nova Varoš", type: "LOCAL_COMMUNITY", lat: 44.76, lng: 17.205 },
    ],
    streets: ["Kralja Petra I Karađorđevića", "Gospodska", "Bulevar vojvode Stepe Stepanovića", "Jovana Dučića", "Aleja Svetog Save", "Kninska", "Branka Popovića", "Cara Lazara", "Krfska"],
  },
  {
    slug: "mostar",
    code: "MO",
    kind: "CITY",
    name: "Mostar",
    grammar: { nom: "Mostar", gen: "Mostara", acc: "Mostar", loc: "Mostaru", gender: "m" },
    description: "Grad na rijeci Neretvi, poznat po Starom mostu, jednom od najprepoznatljivijih simbola Bosne i Hercegovine.",
    center: [43.3438, 17.8078],
    zoom: 13,
    bbox: [43.3, 17.76, 43.39, 17.86],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 43.3438, lng: 17.8078 },
      { slug: "carina", name: "Carina", type: "LOCAL_COMMUNITY", lat: 43.347, lng: 17.816 },
      { slug: "brankovac", name: "Brankovac", type: "LOCAL_COMMUNITY", lat: 43.338, lng: 17.813 },
      { slug: "zalik", name: "Zalik", type: "LOCAL_COMMUNITY", lat: 43.36, lng: 17.815 },
      { slug: "bijeli-brijeg", name: "Bijeli Brijeg", type: "LOCAL_COMMUNITY", lat: 43.35, lng: 17.795 },
      { slug: "rodoc", name: "Rodoč", type: "LOCAL_COMMUNITY", lat: 43.315, lng: 17.793 },
      { slug: "cim", name: "Cim", type: "LOCAL_COMMUNITY", lat: 43.35, lng: 17.775 },
    ],
    streets: ["Maršala Tita", "Kralja Tvrtka", "Bulevar narodne revolucije", "Mostarskog bataljona", "Kneza Domagoja", "Ulica hrvatskih branitelja", "Zagrebačka", "Braće Fejića"],
  },
  {
    slug: "zenica",
    code: "ZE",
    kind: "CITY",
    name: "Zenica",
    grammar: { nom: "Zenica", gen: "Zenice", acc: "Zenicu", loc: "Zenici", gender: "f" },
    description: "Industrijski i univerzitetski centar u dolini rijeke Bosne.",
    center: [44.2034, 17.9077],
    zoom: 13,
    bbox: [44.16, 17.85, 44.25, 17.97],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.2034, lng: 17.9077 },
      { slug: "crkvice", name: "Crkvice", type: "LOCAL_COMMUNITY", lat: 44.212, lng: 17.905 },
      { slug: "pehare", name: "Pehare", type: "LOCAL_COMMUNITY", lat: 44.218, lng: 17.92 },
      { slug: "tetovo", name: "Tetovo", type: "LOCAL_COMMUNITY", lat: 44.195, lng: 17.925 },
      { slug: "kamberovica-polje", name: "Kamberovića polje", type: "LOCAL_COMMUNITY", lat: 44.198, lng: 17.895 },
      { slug: "babino", name: "Babino", type: "LOCAL_COMMUNITY", lat: 44.226, lng: 17.89 },
    ],
    streets: ["Maršala Tita", "Masarykova", "Bulevar Kulina bana", "Školska", "Zmaja od Bosne", "Mehmedalije Maka Dizdara", "Londža"],
  },
  {
    slug: "bihac",
    code: "BI",
    kind: "CITY",
    name: "Bihać",
    grammar: { nom: "Bihać", gen: "Bihaća", acc: "Bihać", loc: "Bihaću", gender: "m" },
    description: "Grad na rijeci Uni, na sjeverozapadu Bosne i Hercegovine, ulaz u Nacionalni park Una.",
    center: [44.8169, 15.8708],
    zoom: 13,
    bbox: [44.78, 15.82, 44.85, 15.93],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.8169, lng: 15.8708 },
      { slug: "ozimice", name: "Ozimice", type: "LOCAL_COMMUNITY", lat: 44.825, lng: 15.86 },
      { slug: "harmani", name: "Harmani", type: "LOCAL_COMMUNITY", lat: 44.808, lng: 15.865 },
      { slug: "pokoj", name: "Pokoj", type: "LOCAL_COMMUNITY", lat: 44.823, lng: 15.885 },
      { slug: "zegar", name: "Žegar", type: "LOCAL_COMMUNITY", lat: 44.81, lng: 15.89 },
    ],
    streets: ["Bosanska", "Bihaćkih branilaca", "Petog korpusa", "Pape Ivana Pavla II", "Ivana Frane Jukića", "Džemala Bijedića"],
  },
  {
    slug: "bijeljina",
    code: "BN",
    kind: "CITY",
    name: "Bijeljina",
    grammar: { nom: "Bijeljina", gen: "Bijeljine", acc: "Bijeljinu", loc: "Bijeljini", gender: "f" },
    description: "Grad u plodnoj ravnici Semberije, na sjeveroistoku zemlje.",
    center: [44.757, 19.215],
    zoom: 13,
    bbox: [44.72, 19.16, 44.79, 19.27],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.757, lng: 19.215 },
      { slug: "hase", name: "Hase", type: "LOCAL_COMMUNITY", lat: 44.765, lng: 19.225 },
      { slug: "ledinci", name: "Ledinci", type: "LOCAL_COMMUNITY", lat: 44.748, lng: 19.205 },
      { slug: "galac", name: "Galac", type: "LOCAL_COMMUNITY", lat: 44.762, lng: 19.2 },
      { slug: "novo-naselje", name: "Novo naselje", type: "LOCAL_COMMUNITY", lat: 44.75, lng: 19.228 },
    ],
    streets: ["Kralja Petra I Karađorđevića", "Njegoševa", "Majevička", "Srpske vojske", "Karađorđeva", "Gavrila Principa"],
  },
  {
    slug: "brcko",
    code: "BR",
    kind: "DISTRICT",
    name: "Brčko",
    grammar: { nom: "Brčko", gen: "Brčkog", acc: "Brčko", loc: "Brčkom", gender: "n" },
    description: "Brčko distrikt Bosne i Hercegovine, samostalna administrativna jedinica na rijeci Savi.",
    center: [44.8726, 18.8108],
    zoom: 13,
    bbox: [44.84, 18.76, 44.91, 18.86],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.8726, lng: 18.8108 },
      { slug: "kolobara", name: "Kolobara", type: "LOCAL_COMMUNITY", lat: 44.878, lng: 18.803 },
      { slug: "rijeke", name: "Rijeke", type: "LOCAL_COMMUNITY", lat: 44.865, lng: 18.82 },
      { slug: "klanac", name: "Klanac", type: "LOCAL_COMMUNITY", lat: 44.868, lng: 18.798 },
    ],
    streets: ["Bulevar mira", "Bosne Srebrene", "Reisa Džemaludina Čauševića", "Cvjetna", "Jovana Dučića"],
  },
  {
    slug: "prijedor",
    code: "PD",
    kind: "CITY",
    name: "Prijedor",
    grammar: { nom: "Prijedor", gen: "Prijedora", acc: "Prijedor", loc: "Prijedoru", gender: "m" },
    description: "Grad na rijekama Sani i Gomjenici, na sjeverozapadu Bosne i Hercegovine.",
    center: [44.9799, 16.7139],
    zoom: 13,
    bbox: [44.95, 16.66, 45.01, 16.76],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.9799, lng: 16.7139 },
      { slug: "pecani", name: "Pećani", type: "LOCAL_COMMUNITY", lat: 44.985, lng: 16.705 },
      { slug: "urije", name: "Urije", type: "LOCAL_COMMUNITY", lat: 44.972, lng: 16.725 },
      { slug: "orlovaca", name: "Orlovača", type: "LOCAL_COMMUNITY", lat: 44.99, lng: 16.725 },
    ],
    streets: ["Kralja Petra I Oslobodioca", "Svetosavska", "Nikole Pašića", "Vožda Karađorđa", "Mladena Stojanovića"],
  },
  {
    slug: "doboj",
    code: "DO",
    kind: "CITY",
    name: "Doboj",
    grammar: { nom: "Doboj", gen: "Doboja", acc: "Doboj", loc: "Doboju", gender: "m" },
    description: "Grad na ušću Usore u Bosnu, važno željezničko čvorište.",
    center: [44.7349, 18.0843],
    zoom: 13,
    bbox: [44.7, 18.04, 44.77, 18.13],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 44.7349, lng: 18.0843 },
      { slug: "carsija", name: "Čaršija", type: "LOCAL_COMMUNITY", lat: 44.738, lng: 18.088 },
      { slug: "usora", name: "Usora", type: "LOCAL_COMMUNITY", lat: 44.72, lng: 18.09 },
      { slug: "makljenovac", name: "Makljenovac", type: "LOCAL_COMMUNITY", lat: 44.75, lng: 18.09 },
    ],
    streets: ["Kneza Lazara", "Svetog Save", "Cara Dušana", "Nemanjina", "Vidovdanska"],
  },
  {
    slug: "trebinje",
    code: "TB",
    kind: "CITY",
    name: "Trebinje",
    grammar: { nom: "Trebinje", gen: "Trebinja", acc: "Trebinje", loc: "Trebinju", gender: "n" },
    description: "Grad na rijeci Trebišnjici, na jugu Hercegovine, poznat po Arslanagića mostu i platanima.",
    center: [42.711, 18.3436],
    zoom: 14,
    bbox: [42.68, 18.3, 42.74, 18.39],
    units: [
      { slug: "centar", name: "Centar", type: "LOCAL_COMMUNITY", lat: 42.711, lng: 18.3436 },
      { slug: "gorica", name: "Gorica", type: "LOCAL_COMMUNITY", lat: 42.715, lng: 18.35 },
      { slug: "bregovi", name: "Bregovi", type: "LOCAL_COMMUNITY", lat: 42.705, lng: 18.355 },
      { slug: "hrupjela", name: "Hrupjela", type: "LOCAL_COMMUNITY", lat: 42.718, lng: 18.335 },
    ],
    streets: ["Njegoševa", "Kralja Petra I Oslobodioca", "Vuka Karadžića", "Jovana Dučića", "Obala Luke Vukalovića"],
  },
];
