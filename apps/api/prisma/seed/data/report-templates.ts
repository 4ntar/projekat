// Bosnian text templates for demo reports (docs/DATABASE_DESIGN.md §13). Each category lists
// concrete problems, so a report's title, description and resolution note stay about the same
// thing. Fictional content: no real people, companies or incidents, no house numbers.
// Sentences avoid first-person past tense so they read naturally for any author.

export interface ProblemTemplate {
  titles: readonly string[];
  /** Paired with `titles` by index when both lists have the same length. */
  openings: readonly string[];
  /** Problem-specific detail sentences. */
  details?: readonly string[];
  /** Public resolution notes, used when staff mark the report RESOLVED. */
  resolved: readonly string[];
  /** A safety hazard: staff assess HIGH severity and occasionally CRITICAL. */
  hazard?: boolean;
  /** Closing sentence that fits only this problem. */
  closing?: string;
}

export interface CategoryProfile {
  problems: readonly ProblemTemplate[];
  /** Category-level detail sentences. */
  details: readonly string[];
  /** Relative frequency of new reports. */
  weight: number;
  /** Seasonal multiplier by local month (0 = January). */
  season?: (month: number) => number;
  /** Multiplier on work durations (lower = fixed faster). */
  speed: number;
  /** Multiplier on community support. */
  appeal: number;
  /** Share of votes that are "Nije prioritet" (-1). */
  downvoteShare: number;
  /** Whether generic impact sentences (children, pedestrians) fit this category. */
  genericImpact: boolean;
}

const winter = (m: number) => m <= 1 || m === 11;
const lateWinter = (m: number) => m <= 3;
const summer = (m: number) => m >= 5 && m <= 7;

export const CATEGORY_PROFILES: Readonly<Record<string, CategoryProfile>> = {
  "ostecenja-cesta": {
    weight: 7,
    season: (m) => (lateWinter(m) ? 1.5 : summer(m) ? 0.8 : 1),
    speed: 1.8,
    appeal: 1.1,
    downvoteShare: 0.08,
    genericImpact: true,
    details: [
      "Na ovom dijelu prolazi i gradski autobus.",
      "Vozači zbog oštećenja prelaze u suprotnu traku.",
      "Oštećenje je sve veće nakon svake zime.",
    ],
    problems: [
      {
        titles: ["Ispucao asfalt duž ulice", "Kolovoz pun pukotina i starih zakrpa"],
        openings: [
          "Asfalt je na ovom dijelu ulice potpuno ispucao i na nekoliko mjesta se odvaja u komadima.",
          "Kolovoz je na dužini od pedesetak metara prekriven pukotinama i starim zakrpama koje se raspadaju.",
        ],
        details: ["Kamenčići s oštećenog dijela razlijeću se ispod guma."],
        resolved: [
          "Oštećeni sloj asfalta je skinut i položen je novi.",
          "Pukotine su sanirane, a najoštećeniji dio kolovoza ponovo je asfaltiran.",
        ],
      },
      {
        titles: ["Ulegnuće kolovoza kod raskrsnice", "Slegao se kolovoz na raskrsnici"],
        openings: [
          "Kod raskrsnice se kolovoz vidno ulegnuo, pa vozila moraju naglo usporavati.",
          "Na samoj raskrsnici kolovoz se slegao i napravio udubljenje preko cijele trake.",
        ],
        resolved: [
          "Ulegnuće je popunjeno, a kolovoz na raskrsnici ponovo asfaltiran.",
          "Sanirana je podloga i postavljen novi asfalt na mjestu ulegnuća.",
        ],
      },
      {
        titles: ["Kolovoz oštećen nakon radova na cijevima", "Nesaniran prekop preko ulice"],
        openings: [
          "Nakon radova na cijevima kanal je zatrpan, ali nije asfaltiran, pa se taj dio kolovoza slegao.",
          "Prekop preko ulice ostavljen je samo zasut šljunkom i sada je dublji od ostatka kolovoza.",
        ],
        resolved: ["Prekop je zbijen i asfaltiran u punoj širini.", "Kolovoz je na mjestu prekopa vraćen u prvobitno stanje."],
      },
      {
        titles: ["Udubljenje u kojem se skuplja voda", "Lokva na kolovozu nakon svake kiše"],
        openings: [
          "U udubljenju na sredini kolovoza nakon svake kiše stoji voda, a vozila je prskaju po pješacima.",
          "Na ovom dijelu ulice kolovoz nema pad, pa se voda zadržava danima nakon kiše.",
        ],
        details: ["Zimi se na tom mjestu stvara poledica."],
        resolved: [
          "Kolovoz je izravnan i dobio je pravilan pad prema slivniku.",
          "Udubljenje je sanirano, a voda sada otiče u slivnik.",
        ],
      },
      {
        titles: ["Odlomljena ivica kolovoza", "Oštećena ivica ceste uz trotoar"],
        openings: [
          "Ivica kolovoza uz trotoar je odlomljena, pa vozila pri mimoilaženju upadaju u oštećenje.",
          "Rub ceste se odlama u dužini od nekoliko metara i ostaje oštra stepenica prema bankini.",
        ],
        resolved: ["Ivica kolovoza je sanirana i ojačana.", "Odlomljeni rub ceste je popravljen."],
      },
    ],
  },

  "udarne-rupe": {
    weight: 10,
    season: (m) => (lateWinter(m) ? 1.7 : summer(m) ? 0.8 : 1),
    speed: 1,
    appeal: 1.3,
    downvoteShare: 0.06,
    genericImpact: true,
    details: [
      "Kada pada kiša, rupa se napuni vodom i uopće se ne vidi.",
      "Biciklisti i motociklisti su posebno ugroženi.",
      "Rupa se svakim danom širi.",
    ],
    problems: [
      {
        titles: ["Duboka udarna rupa na kolovozu", "Velika rupa nasred ceste"],
        openings: [
          "Na kolovozu se otvorila duboka udarna rupa, otprilike pola metra u promjeru.",
          "Nasred ceste je velika rupa koju vozači primijete tek kada su sasvim blizu.",
        ],
        resolved: ["Rupa je sanirana vrućim asfaltom.", "Udarna rupa je očišćena i zakrpljena."],
        closing: "Bilo bi dobro da se mjesto barem označi dok se rupa ne sanira.",
      },
      {
        titles: ["Niz rupa u desnoj traci", "Nekoliko udarnih rupa jedna do druge"],
        openings: [
          "U desnoj traci je nekoliko rupa jedna do druge, pa ih vozači zaobilaze prelazeći u suprotnu traku.",
          "Na kratkom dijelu ulice nastalo je pet-šest udarnih rupa.",
        ],
        resolved: ["Sve rupe na ovom dijelu ulice su zakrpljene.", "Desna traka je sanirana u dužini od tridesetak metara."],
      },
      {
        titles: ["Udarna rupa oko šahta", "Propao asfalt oko poklopca šahta"],
        openings: [
          "Oko šahta na sredini ceste asfalt je propao i napravila se rupa duboka desetak centimetara.",
          "Poklopac šahta je sada viši od kolovoza jer se asfalt oko njega urušio.",
        ],
        resolved: ["Šaht je niveliran, a asfalt oko njega obnovljen.", "Sanirana je rupa oko šahta i poklopac podignut u ravan kolovoza."],
      },
      {
        titles: ["Rupa ispred pješačkog prelaza", "Udarna rupa na pješačkom prelazu"],
        openings: [
          "Odmah ispred pješačkog prelaza je rupa koju vozači izbjegavaju naglim kočenjem.",
          "Na samom pješačkom prelazu je rupa u koju pješaci lako zakorače.",
        ],
        resolved: ["Rupa ispred prelaza je sanirana, a oznake prelaza obnovljene.", "Rupa na prelazu je zakrpljena."],
      },
      {
        titles: ["Opasna rupa na krivini", "Rupa na krivini oštećuje gume"],
        openings: [
          "Rupa na krivini je teško uočljiva, a već je nekoliko automobila oštetilo gume.",
          "Na izlazu iz krivine je duboka rupa koju vozači ne mogu na vrijeme vidjeti.",
        ],
        resolved: ["Rupa na krivini je hitno sanirana.", "Oštećenje na krivini je zakrpljeno."],
        hazard: true,
        closing: "Bilo bi dobro da se mjesto barem označi dok se rupa ne sanira.",
      },
      {
        titles: ["Rupa kod autobuskog stajališta", "Udarna rupa na ugibalištu stajališta"],
        openings: [
          "Na ugibalištu autobuskog stajališta je duboka rupa puna vode.",
          "Autobusi prilikom zaustavljanja upadaju u rupu i prskaju putnike koji čekaju.",
        ],
        resolved: ["Ugibalište stajališta je asfaltirano.", "Rupa na stajalištu je sanirana."],
      },
    ],
  },

  "osteceni-trotoari": {
    weight: 6,
    speed: 1.5,
    appeal: 1,
    downvoteShare: 0.08,
    genericImpact: true,
    details: [
      "Starijim osobama i roditeljima s kolicima je teško proći.",
      "Pješaci zbog toga hodaju kolovozom.",
      "Prolaznici se ovdje često spotaknu.",
    ],
    problems: [
      {
        titles: ["Izdignute ploče na trotoaru", "Klimave ploče na pješačkoj stazi"],
        openings: [
          "Ploče na trotoaru su izdignute i klimaju se, pa se prolaznici lako spotaknu.",
          "Nekoliko ploča na trotoaru je labavo i pri svakom koraku se pomjeraju.",
        ],
        resolved: ["Ploče su skinute i ponovo postavljene na novu podlogu.", "Labave ploče su učvršćene, a oštećene zamijenjene."],
      },
      {
        titles: ["Polomljen rubnjak na trotoaru", "Razbijen ivičnjak uz kolovoz"],
        openings: [
          "Rubnjak uz trotoar je polomljen, a komadi betona leže po stazi.",
          "Ivičnjak je razbijen na nekoliko mjesta i armatura viri iz betona.",
        ],
        resolved: ["Polomljeni rubnjak je zamijenjen novim.", "Ivičnjak je popravljen, a ostaci betona uklonjeni."],
      },
      {
        titles: ["Trotoar podignut korijenjem drveća", "Korijenje razbilo asfalt na trotoaru"],
        openings: [
          "Korijenje drveća je podiglo asfalt na trotoaru i napravilo stepenik od nekoliko centimetara.",
          "Asfalt na trotoaru je ispucao i izdigao se iznad korijenja drvoreda.",
        ],
        resolved: ["Trotoar je saniran, a korijenje zaštićeno bez sječe stabala.", "Oštećeni dio trotoara je izravnan i ponovo asfaltiran."],
      },
      {
        titles: ["Rupa na trotoaru ispred ulaza", "Propao trotoar ispred zgrade"],
        openings: [
          "Ispred ulaza u zgradu je rupa na trotoaru u koju je lako upasti, naročito po mraku.",
          "Dio trotoara ispred zgrade je propao i napravila se udubina.",
        ],
        resolved: ["Rupa na trotoaru je popunjena i asfaltirana.", "Trotoar ispred ulaza je popravljen."],
      },
      {
        titles: ["Nedostaju ploče na trotoaru", "Trotoar bez nekoliko ploča"],
        openings: [
          "Na dijelu trotoara nedostaje nekoliko ploča, a ostale su labave.",
          "Nakon radova na instalacijama ploče na trotoaru nisu vraćene.",
        ],
        resolved: ["Postavljene su nove ploče na cijelom oštećenom dijelu.", "Trotoar je vraćen u prvobitno stanje."],
      },
    ],
  },

  "autobuska-stajalista": {
    weight: 3,
    speed: 1.2,
    appeal: 0.8,
    downvoteShare: 0.12,
    genericImpact: false,
    details: ["Na ovom stajalištu svako jutro čeka mnogo učenika.", "Stajalište koriste i starije osobe iz obližnjeg naselja."],
    problems: [
      {
        titles: ["Razbijeno staklo na nadstrešnici", "Polomljeno staklo na autobuskom stajalištu"],
        openings: [
          "Na nadstrešnici autobuskog stajališta razbijeno je bočno staklo, a krhotine su još na tlu.",
          "Staklo na nadstrešnici je napuklo i ispalo, a oštri komadi su ostali u okviru.",
        ],
        resolved: ["Zamijenjeno je staklo na nadstrešnici, a krhotine uklonjene.", "Nadstrešnica je popravljena."],
      },
      {
        titles: ["Na stajalištu nema reda vožnje", "Nečitljiv red vožnje na stajalištu"],
        openings: [
          "Na stajalištu već duže vrijeme nema istaknutog reda vožnje, pa putnici ne znaju kada dolazi autobus.",
          "Red vožnje na stajalištu je potrgan i nečitljiv.",
        ],
        resolved: ["Postavljen je novi red vožnje.", "Na stajalištu je istaknut ažuran red vožnje."],
      },
      {
        titles: ["Polomljena klupa na stajalištu", "Na stajalištu nema gdje sjesti"],
        openings: [
          "Klupa na stajalištu je polomljena i putnici koji čekaju nemaju gdje sjesti.",
          "Sa stajališta je uklonjena oštećena klupa, a nova nije postavljena.",
        ],
        resolved: ["Na stajalište je postavljena nova klupa.", "Klupa na stajalištu je popravljena."],
      },
      {
        titles: ["Nadstrešnica stajališta prokišnjava", "Oštećen krov nadstrešnice"],
        openings: [
          "Krov nadstrešnice prokišnjava, pa se putnici po kiši ne mogu skloniti.",
          "Krovni panel na nadstrešnici je napukao i voda curi po klupi.",
        ],
        resolved: ["Zamijenjen je krovni panel nadstrešnice.", "Krov nadstrešnice je popravljen."],
      },
      {
        titles: ["Oštećen znak autobuskog stajališta", "Nakrivljen stub s oznakom stajališta"],
        openings: [
          "Znak stajališta je nakrivljen i djelimično otkinut, pa ga vozači i putnici teško uočavaju.",
          "Stub s oznakom stajališta je udaren i nagnut prema kolovozu.",
        ],
        resolved: ["Znak stajališta je ispravljen i učvršćen.", "Postavljen je novi stub s oznakom stajališta."],
      },
    ],
  },

  "saobracajna-signalizacija": {
    weight: 4,
    speed: 0.5,
    appeal: 1.2,
    downvoteShare: 0.05,
    genericImpact: true,
    details: ["Ujutro, kada djeca idu u školu, ovdje je posebno opasno.", "U vršnim satima ovdje se stvaraju velike gužve."],
    problems: [
      {
        titles: ["Semafor na raskrsnici ne radi", "Ugašen semafor na prometnoj raskrsnici"],
        openings: [
          "Semafor na raskrsnici ne radi od jutros, pa vozila prolaze bez reda.",
          "Svjetla na semaforu su potpuno ugašena, a raskrsnica je vrlo prometna.",
        ],
        resolved: ["Kvar na semaforu je otklonjen i uređaj radi ispravno.", "Zamijenjen je neispravan upravljački modul semafora."],
        hazard: true,
      },
      {
        titles: ["Oboren znak „Stop“", "Saobraćajni znak „Stop“ leži pored ceste"],
        openings: [
          "Znak „Stop“ je oboren i leži pored ceste, pa vozači iz sporedne ulice ne znaju da moraju stati.",
          "Stub sa znakom „Stop“ je savijen do zemlje i znak se ne vidi.",
        ],
        resolved: ["Znak „Stop“ je ponovo postavljen na novi stub.", "Postavljen je novi znak „Stop“."],
        hazard: true,
      },
      {
        titles: ["Izblijedio pješački prelaz", "Ne vide se oznake pješačkog prelaza"],
        openings: [
          "Oznake pješačkog prelaza su skoro potpuno izblijedjele i vozači ga ne primjećuju.",
          "Zebra na prelazu se skoro i ne vidi, naročito noću i po kiši.",
        ],
        resolved: ["Pješački prelaz je obnovljen novom bojom.", "Oznake prelaza na kolovozu su ponovo iscrtane."],
      },
      {
        titles: ["Pješački semafor stalno treperi žuto", "Ne radi semafor za pješake"],
        openings: [
          "Pješački semafor već danima samo treperi žuto i pješaci ne znaju kada smiju preći.",
          "Zeleno svjetlo za pješake se ne pali, pa ljudi prelaze na crveno.",
        ],
        resolved: ["Pješački semafor je popravljen.", "Zamijenjene su sijalice i provjerena signalizacija za pješake."],
      },
      {
        titles: ["Saobraćajni znak zaklonjen granama", "Ne vidi se znak zbog krošnje"],
        openings: [
          "Grane drveta potpuno zaklanjaju saobraćajni znak, pa se vidi tek kada mu se priđe sasvim blizu.",
          "Znak za prednost prolaza je sakriven iza krošnje.",
        ],
        resolved: ["Grane su orezane i znak je ponovo vidljiv.", "Krošnja je orezana, a znak očišćen."],
      },
      {
        titles: ["Nema znaka ograničenja brzine kod škole", "Kod škole nedostaje saobraćajna signalizacija"],
        openings: [
          "Ispred škole nema znaka za ograničenje brzine, a automobili ovdje voze prebrzo.",
          "U zoni škole nema ni znakova ni usporivača, a djeca svakodnevno prelaze ulicu.",
        ],
        resolved: ["Postavljeni su znakovi zone škole i ograničenja brzine.", "Zona škole je označena i dobila je dodatnu signalizaciju."],
      },
      {
        titles: ["Ne radi zvučni signal na semaforu", "Semafor bez zvučnog signala za slijepe"],
        openings: [
          "Zvučni signal na semaforu ne radi, pa slijepe i slabovidne osobe ne mogu sigurno preći ulicu.",
          "Semafor na prelazu više ne daje zvučni signal kada se upali zeleno svjetlo.",
        ],
        resolved: ["Zvučni signal na semaforu je popravljen.", "Zamijenjen je zvučni modul na pješačkom semaforu."],
      },
    ],
  },

  "javna-rasvjeta": {
    weight: 9,
    season: (m) => (winter(m) || m === 10 ? 1.4 : 1),
    speed: 0.6,
    appeal: 1.2,
    downvoteShare: 0.06,
    genericImpact: true,
    details: [
      "Ulicom uveče prolazi mnogo ljudi koji se vraćaju s posla.",
      "Zimi se mrak spušta već oko pet sati, pa je problem još veći.",
      "Roditelji se plaše puštati djecu napolje kada padne mrak.",
    ],
    problems: [
      {
        titles: ["Ne radi ulična rasvjeta u cijeloj ulici", "Cijela ulica u mraku"],
        openings: [
          "Već nekoliko večeri ne radi nijedna ulična svjetiljka u ovom dijelu ulice.",
          "Kada padne mrak, cijela ulica ostaje bez rasvjete.",
        ],
        resolved: ["Otklonjen je kvar na napojnom kablu i rasvjeta ponovo radi.", "Zamijenjen je osigurač u ormariću javne rasvjete."],
      },
      {
        titles: ["Svjetiljka treperi cijelu noć", "Lampa ispred zgrade se pali i gasi"],
        openings: [
          "Svjetiljka ispred zgrade treperi cijelu noć i uopće ne osvjetljava trotoar.",
          "Lampa na stubu se svakih nekoliko sekundi pali i gasi.",
        ],
        resolved: ["Zamijenjena je neispravna svjetiljka.", "Svjetiljka je zamijenjena novom LED svjetiljkom."],
      },
      {
        titles: ["Mrak na pješačkom prelazu", "Ne radi rasvjeta iznad pješačkog prelaza"],
        openings: [
          "Na pješačkom prelazu je potpuni mrak, a vozači pješake primijete tek u posljednjem trenutku.",
          "Svjetiljka iznad pješačkog prelaza ne radi, pa se prelaz noću ne vidi.",
        ],
        resolved: ["Rasvjeta na pješačkom prelazu je popravljena.", "Iznad prelaza je postavljena nova svjetiljka."],
        hazard: true,
      },
      {
        titles: ["Lampa svijetli i po danu", "Ulična svjetla rade danju"],
        openings: [
          "Lampe u ulici svijetle i tokom dana, dok neke susjedne noću ne rade.",
          "Ulična rasvjeta je upaljena cijeli dan, što je nepotreban trošak.",
        ],
        resolved: ["Podešen je senzor za uključivanje rasvjete.", "Zamijenjen je neispravan svjetlosni senzor."],
      },
      {
        titles: ["Ne radi rasvjeta u parku", "Park potpuno mračan uveče"],
        openings: [
          "U parku su ugašene skoro sve lampe, pa se staze uveče ne vide.",
          "Staze kroz park nakon zalaska sunca ostaju bez ikakvog svjetla.",
        ],
        resolved: ["Popravljena je rasvjeta duž staza u parku.", "Zamijenjene su svjetiljke u parku."],
      },
      {
        titles: ["Otvoren stub javne rasvjete", "Vide se kablovi na stubu rasvjete"],
        openings: [
          "Poklopac na dnu stuba javne rasvjete je otvoren i vide se kablovi.",
          "Na stubu rasvjete nedostaje poklopac, a unutra su dostupni kablovi.",
        ],
        resolved: ["Stub je zatvoren novim poklopcem, a instalacija provjerena.", "Kablovi su izolovani i postavljen je novi poklopac."],
        hazard: true,
      },
    ],
  },

  "divlje-deponije": {
    weight: 8,
    season: (m) => (m >= 3 && m <= 8 ? 1.2 : 1),
    speed: 0.8,
    appeal: 1.2,
    downvoteShare: 0.07,
    genericImpact: false,
    details: [
      "Otpad privlači pse lutalice i glodare.",
      "Čini se da ovdje otpad dovoze i vozilima sa strane.",
      "Kada pada kiša, smeće se spira u vodu.",
    ],
    problems: [
      {
        titles: ["Divlja deponija pored rijeke", "Smeće na obali rijeke"],
        openings: [
          "Pored obale rijeke nastala je divlja deponija: vreće sa smećem, plastika i dijelovi namještaja.",
          "Obala rijeke je zatrpana kesama, plastičnim bocama i kabastim otpadom.",
        ],
        resolved: ["Otpad s obale je uklonjen, a lokacija očišćena.", "Deponija je sanirana i odvezeno je nekoliko kamiona otpada."],
      },
      {
        titles: ["Šut istovaren na zelenu površinu", "Građevinski otpad pored puta"],
        openings: [
          "Neko je na zelenu površinu istovario veću količinu šuta i građevinskog otpada.",
          "Pored puta je ostavljena gomila šuta, pločica i starih vreća od cementa.",
        ],
        resolved: ["Šut je uklonjen, a zelena površina očišćena.", "Građevinski otpad je odvezen."],
      },
      {
        titles: ["Stari namještaj ostavljen pored puta", "Kabasti otpad pored kontejnera"],
        openings: [
          "Pored puta su ostavljeni stari kauč, ormar i nekoliko dušeka.",
          "Uz kontejnere stoje stari namještaj, frižider i dijelovi kuhinje.",
        ],
        resolved: ["Kabasti otpad je odvezen.", "Namještaj je uklonjen u okviru odvoza kabastog otpada."],
      },
      {
        titles: ["Gomila otpada iza garaža", "Divlja deponija iza zgrade"],
        openings: [
          "Iza garaža se mjesecima gomila otpad i sada se širi neugodan miris.",
          "Prostor iza zgrade pretvorio se u odlagalište smeća.",
        ],
        resolved: ["Prostor iza garaža je očišćen.", "Otpad je uklonjen, a postavljena je i tabla sa zabranom odlaganja."],
      },
      {
        titles: ["Otpad bačen u potok", "Potok pun plastike"],
        openings: [
          "U potoku i na njegovim obalama ima sve više plastičnih boca i kesa.",
          "Korito potoka je zatrpano smećem i voda se zadržava.",
        ],
        resolved: ["Korito potoka je očišćeno od otpada.", "Otpad iz potoka je izvađen i odvezen."],
      },
      {
        titles: ["Divlja deponija na ulazu u šumu", "Smeće uz šumski put"],
        openings: [
          "Na ulazu u šumu redovno se istovaraju vreće sa smećem i ostaci od renoviranja.",
          "Uz šumski put je nekoliko gomila otpada.",
        ],
        resolved: ["Lokacija uz šumski put je očišćena.", "Otpad je uklonjen, a prilaz za vozila zatvoren rampom."],
      },
    ],
  },

  "neodvezen-otpad": {
    weight: 8,
    season: (m) => (m === 6 || m === 7 ? 1.3 : m === 11 ? 1.2 : 1),
    speed: 0.3,
    appeal: 1,
    downvoteShare: 0.1,
    genericImpact: false,
    details: [
      "Po vrućini se širi jak neugodan miris.",
      "Kontejneri su odmah pored dječijeg igrališta.",
      "Stanari su se već žalili, ali se ništa nije promijenilo.",
    ],
    problems: [
      {
        titles: ["Kontejneri prepuni danima", "Prepuni kontejneri u naselju"],
        openings: [
          "Kontejneri na ovoj lokaciji nisu ispražnjeni već nekoliko dana i otpad se gomila oko njih.",
          "Svi kontejneri su prepuni, a smeće se već gomila na trotoaru.",
        ],
        resolved: ["Otpad je odvezen, a prostor oko kontejnera očišćen.", "Kontejneri su ispražnjeni i oprani."],
      },
      {
        titles: ["Smeće nije odvezeno u redovnom terminu", "Odvoz smeća kasni već sedmicu"],
        openings: [
          "Odvoz smeća nije došao u redovnom terminu, pa su kontejneri prepuni.",
          "Već sedmicu niko nije odvezao smeće iz ove ulice.",
        ],
        resolved: ["Odvoz je obavljen, a ulica vraćena u redovni raspored odvoza.", "Smeće je odvezeno vanrednim odvozom."],
      },
      {
        titles: ["Vreće sa smećem oko kontejnera", "Razbacano smeće oko kontejnera"],
        openings: [
          "Oko kontejnera leže pocijepane vreće sa smećem koje razvlače psi i mačke.",
          "Smeće iz pocijepanih vreća razneseno je po cijelom parkingu.",
        ],
        resolved: ["Prostor oko kontejnera je očišćen.", "Otpad je pokupljen, a lokacija je dobila dodatni kontejner."],
      },
      {
        titles: ["Prevrnut kontejner na trotoaru", "Kontejner prevrnut na kolovoz"],
        openings: [
          "Kontejner je prevrnut i zauzima pola trotoara, a otpad je razbacan po ulici.",
          "Vjetar je prevrnuo kontejner na kolovoz i vozila ga zaobilaze.",
        ],
        resolved: ["Kontejner je vraćen na mjesto i ispražnjen.", "Kontejner je uspravljen, a ulica očišćena."],
      },
      {
        titles: ["Kontejner za plastiku stalno pun", "Pun kontejner za reciklažu"],
        openings: [
          "Kontejner za plastiku je stalno pun, pa ljudi ambalažu ostavljaju pored njega.",
          "Kontejneri za reciklažu se ne prazne redovno i ambalaža stoji pored njih.",
        ],
        resolved: ["Kontejner za reciklažu se sada prazni dva puta sedmično.", "Ambalaža je odvezena, a kontejneri se češće prazne."],
      },
    ],
  },

  vodovod: {
    weight: 5,
    season: (m) => (winter(m) ? 1.3 : 1),
    speed: 0.4,
    appeal: 1,
    downvoteShare: 0.05,
    genericImpact: false,
    details: ["Zimi se ovdje stvara poledica.", "Šteta je što se toliko pitke vode gubi.", "Voda podlokava asfalt i trotoar."],
    problems: [
      {
        titles: ["Voda izbija iz asfalta", "Curi voda ispod kolovoza"],
        openings: [
          "Iz pukotine na asfaltu stalno izbija voda i teče niz ulicu.",
          "Ispod kolovoza očigledno curi cijev jer je asfalt stalno mokar, čak i kada nema kiše.",
        ],
        resolved: ["Kvar na cijevi je otklonjen, a kolovoz vraćen u prvobitno stanje.", "Zamijenjen je dotrajali dio cijevi."],
      },
      {
        titles: ["Pukla cijev, voda teče niz ulicu", "Puknuće vodovodne cijevi"],
        openings: [
          "Pukla je cijev i voda u mlazu teče preko kolovoza.",
          "Iz zemlje pored trotoara šiklja voda, a ulica je poplavljena.",
        ],
        resolved: ["Puknuće je sanirano, a snabdijevanje vodom je ponovo uredno.", "Cijev je zamijenjena, a iskop zatrpan i asfaltiran."],
        hazard: true,
      },
      {
        titles: ["Javna česma ne radi", "Česma u parku bez vode"],
        openings: [
          "Javna česma ne radi već duže vrijeme, a mnogi prolaznici je koriste ljeti.",
          "Iz česme u parku više ne teče voda.",
        ],
        resolved: ["Česma je popravljena i ponovo radi.", "Zamijenjen je ventil na česmi."],
      },
      {
        titles: ["Nizak pritisak vode u naselju", "Na višim spratovima nema vode"],
        openings: [
          "Pritisak vode je u posljednje vrijeme toliko nizak da na višim spratovima voda jedva teče.",
          "Svako veče na višim spratovima nestane vode.",
        ],
        resolved: ["Otklonjen je kvar na regulatoru pritiska.", "Pritisak u mreži je normalizovan nakon popravke pumpe."],
      },
      {
        titles: ["Curi ventil u šahtu", "Šum vode iz šahta"],
        openings: [
          "Ventil u vodovodnom šahtu propušta i šaht je pun vode.",
          "Iz šahta se čuje šum vode, a oko poklopca je stalno mokro.",
        ],
        resolved: ["Ventil u šahtu je zamijenjen.", "Zaptivanje ventila u šahtu je popravljeno."],
      },
      {
        titles: ["Voda curi iz hidranta", "Oštećen hidrant pored trotoara"],
        openings: [
          "Hidrant pored trotoara curi i oko njega se stvorila velika lokva.",
          "Hidrant je udaren i iz njega stalno curi voda.",
        ],
        resolved: ["Hidrant je popravljen.", "Oštećeni hidrant je zamijenjen."],
      },
    ],
  },

  kanalizacija: {
    weight: 5,
    speed: 0.6,
    appeal: 1.1,
    downvoteShare: 0.05,
    genericImpact: true,
    details: ["Djeca se igraju u blizini.", "Voda ulazi i u podrume obližnjih zgrada.", "Problem se ponavlja nakon svakog jačeg pljuska."],
    problems: [
      {
        titles: ["Otvoren šaht na trotoaru", "Šaht bez poklopca"],
        openings: [
          "Na trotoaru je šaht bez poklopca, a rupa je duboka i nije ničim označena.",
          "S kanalizacionog šahta je nestao poklopac i otvor je ostao nezaštićen.",
        ],
        resolved: ["Postavljen je novi poklopac šahta.", "Šaht je zatvoren novim livenim poklopcem."],
        hazard: true,
        closing: "Molim da se šaht hitno zatvori ili barem ogradi.",
      },
      {
        titles: ["Začepljen slivnik plavi ulicu", "Voda stoji na raskrsnici nakon kiše"],
        openings: [
          "Slivnik je začepljen lišćem i blatom, pa nakon svake kiše voda poplavi cijelu ulicu.",
          "Slivnici na raskrsnici se ne čiste i voda nakon kiše stoji satima.",
        ],
        resolved: ["Slivnik je očišćen i voda normalno otiče.", "Očišćeni su slivnici i priključci na raskrsnici."],
      },
      {
        titles: ["Izlijevanje kanalizacije u dvorištu", "Kanalizacija se izlijeva iz šahta"],
        openings: [
          "U dvorištu zgrade se iz šahta izlijeva kanalizacija i širi se jak miris.",
          "Iz šahta na zelenoj površini izlazi otpadna voda.",
        ],
        resolved: ["Kanalizacioni vod je pročišćen i izlijevanje je zaustavljeno.", "Otklonjeno je začepljenje, a površina dezinfikovana."],
      },
      {
        titles: ["Polomljen poklopac šahta", "Napukao poklopac šahta na kolovozu"],
        openings: [
          "Poklopac šahta na kolovozu je napukao i pomjera se kada preko njega pređe auto.",
          "Poklopac šahta je polomljen na pola i propada pod težinom vozila.",
        ],
        resolved: ["Zamijenjen je poklopac šahta.", "Šaht je dobio novi poklopac i ram."],
        hazard: true,
      },
      {
        titles: ["Neugodan miris iz kanalizacije", "Smrad iz slivnika"],
        openings: [
          "Iz kanalizacionih otvora se, naročito uveče, širi vrlo neugodan miris.",
          "Iz slivnika se širi smrad koji se osjeti u cijeloj ulici.",
        ],
        resolved: ["Kanalizacija je isprana i problem s mirisom je otklonjen.", "Na slivnicima su postavljeni sifoni."],
      },
    ],
  },

  "djecija-igralista": {
    weight: 4,
    season: (m) => (m >= 3 && m <= 8 ? 1.4 : winter(m) ? 0.5 : 1),
    speed: 1.3,
    appeal: 1.2,
    downvoteShare: 0.05,
    genericImpact: false,
    details: [
      "Igralište svakodnevno koristi mnogo djece iz okolnih zgrada.",
      "U blizini je vrtić, pa je igralište puno i tokom dana.",
    ],
    problems: [
      {
        titles: ["Polomljena ljuljačka na igralištu", "Ljuljački pukao lanac"],
        openings: [
          "Ljuljačka je bez sjedišta, a lanci vise na visini dječije glave.",
          "Na dječijem igralištu je polomljen lanac na ljuljački, a sjedište visi na jednoj strani.",
        ],
        resolved: ["Zamijenjeni su lanac i sjedište na ljuljački.", "Ljuljačka je popravljena, a pregledane su i ostale sprave."],
      },
      {
        titles: ["Ogoljeni vijci na toboganu", "Oštre ivice na toboganu"],
        openings: [
          "Na toboganu vire vijci i oštre ivice o koje se djeca mogu povrijediti.",
          "Plastika na toboganu je napukla i ima oštre ivice.",
        ],
        resolved: ["Tobogan je popravljen, a vijci zaštićeni kapicama.", "Oštećeni dio tobogana je zamijenjen."],
        hazard: true,
      },
      {
        titles: ["Oštećena podloga na igralištu", "Pocijepana gumena podloga ispod sprava"],
        openings: [
          "Podloga na igralištu je izdignuta i djeca se spotiču.",
          "Gumena podloga ispod sprava je pocijepana i na više mjesta se vidi beton.",
        ],
        resolved: ["Oštećeni dio podloge je zamijenjen.", "Postavljena je nova zaštitna podloga."],
      },
      {
        titles: ["Razvaljena ograda igrališta", "Igralište bez ograde prema ulici"],
        openings: [
          "Ograda oko igrališta je razvaljena, pa mala djeca mogu istrčati na ulicu.",
          "Dio ograde prema ulici je srušen i nije zamijenjen.",
        ],
        resolved: ["Ograda igrališta je popravljena.", "Postavljena je nova ograda prema ulici."],
      },
      {
        titles: ["Klackalica bez sjedišta", "Polomljena klackalica"],
        openings: ["Klackalica nema jedno sjedište, a metalna šipka strši.", "Klackalica je napukla na sredini i opasno se njiše."],
        resolved: ["Klackalica je popravljena.", "Polomljena klackalica je uklonjena i postavljena je nova."],
      },
      {
        titles: ["Zapušteno dječije igralište", "Igralište zaraslo u travu"],
        openings: [
          "Na igralištu nema nijedne ispravne sprave, a okolo ima razbijenog stakla.",
          "Igralište je zaraslo u travu, sprave su zarđale, a pijesak u pješčaniku godinama nije mijenjan.",
        ],
        resolved: ["Igralište je očišćeno, a sprave popravljene i obojene.", "Zamijenjen je pijesak, a igralište uređeno."],
      },
    ],
  },

  "zelene-povrsine": {
    weight: 5,
    season: (m) => (m >= 4 && m <= 7 ? 1.8 : winter(m) ? 0.4 : 1),
    speed: 0.9,
    appeal: 0.9,
    downvoteShare: 0.14,
    genericImpact: false,
    details: [
      "U visokoj travi ima i krpelja, pa je ljudi izbjegavaju.",
      "Ovuda prolaze djeca na putu do škole.",
      "Ovaj park je nekada bio jako lijepo uređen.",
    ],
    problems: [
      {
        titles: ["Neokošen park, trava do koljena", "Park se ne kosi"],
        openings: [
          "Park već duže vrijeme nije pokošen i trava je narasla skoro do koljena.",
          "Zelena površina u parku nije košena od proljeća.",
        ],
        resolved: ["Park je pokošen i uređen.", "Površina je pokošena, a otpad iz trave uklonjen."],
      },
      {
        titles: ["Suha grana visi iznad staze", "Opasna suha grana u parku"],
        openings: [
          "Iznad pješačke staze visi velika suha grana koja bi mogla pasti na prolaznike.",
          "Na stablu pored klupa je napukla debela grana.",
        ],
        resolved: ["Suha grana je uklonjena, a stablo orezano.", "Stablo je orezano i pregledano."],
        hazard: true,
      },
      {
        titles: ["Zapuštena zelena površina između zgrada", "Korov i smeće na zelenoj površini"],
        openings: [
          "Zelena površina između zgrada je zapuštena, puna korova i smeća.",
          "Travnjak ispred zgrade se ne održava i pretvorio se u šikaru.",
        ],
        resolved: ["Zelena površina je očišćena i uređena.", "Uklonjen je korov i zasađeno novo grmlje."],
      },
      {
        titles: ["Oboreno stablo nakon nevremena", "Palo drvo preko staze"],
        openings: [
          "Nakon nevremena stablo je palo preko staze i zaklanja prolaz.",
          "Vjetar je oborio stablo koje sada leži preko pješačke staze.",
        ],
        resolved: ["Oboreno stablo je isječeno i uklonjeno.", "Staza je očišćena od palog drveta."],
        hazard: true,
      },
      {
        titles: ["Živica zaklanja pogled na raskrsnicu", "Prerasla živica uz trotoar"],
        openings: [
          "Živica uz raskrsnicu je toliko narasla da vozači ne vide pješake ni vozila iz sporedne ulice.",
          "Živica je prerasla preko trotoara, pa pješaci moraju na kolovoz.",
        ],
        resolved: ["Živica je orezana.", "Živica je skraćena i oblikovana."],
      },
    ],
  },

  "javne-klupe": {
    weight: 3,
    speed: 1.1,
    appeal: 0.6,
    downvoteShare: 0.18,
    genericImpact: false,
    details: ["Stariji ljudi iz naselja ovdje često sjede.", "Ovo su jedine klupe na dugoj stazi."],
    problems: [
      {
        titles: ["Polomljena klupa u parku", "Istrunule daske na klupi"],
        openings: [
          "Klupa u parku je polomljena, nedostaju dvije daske, a iz preostalih vire ekseri.",
          "Daske na klupi su istrunule i propale.",
        ],
        resolved: ["Klupa je popravljena i dobila je nove daske.", "Zamijenjene su daske na klupi."],
      },
      {
        titles: ["Klupa bez naslona", "Otpao naslon na klupi"],
        openings: ["Klupi je otpao naslon i više se ne može normalno koristiti.", "Naslon klupe je odvaljen i leži pored nje."],
        resolved: ["Naslon je vraćen i učvršćen.", "Klupa je popravljena."],
      },
      {
        titles: ["Uklonjene klupe sa šetališta", "Na šetalištu više nema klupa"],
        openings: [
          "Sa šetališta su uklonjene klupe i nisu postavljene nove, pa stariji nemaju gdje predahnuti.",
          "Klupe uz šetalište su uklonjene prije nekoliko mjeseci.",
        ],
        resolved: ["Na šetalište su postavljene nove klupe.", "Postavljene su tri nove klupe."],
      },
      {
        titles: ["Klimava klupa", "Klupa odvojena od temelja"],
        openings: [
          "Klupa se klima jer je jedna noga odvojena od betonskog temelja.",
          "Klupa nije pričvršćena i prevrne se kada neko sjedne na kraj.",
        ],
        resolved: ["Klupa je ponovo pričvršćena za temelj.", "Klupa je učvršćena."],
      },
      {
        titles: ["Klupe išarane grafitima", "Uništene klupe na trgu"],
        openings: [
          "Klupe na trgu su išarane grafitima, a jedna je i polomljena.",
          "Nekoliko klupa na trgu je oštećeno i prljavo.",
        ],
        resolved: ["Klupe su očišćene i obojene.", "Oštećena klupa je zamijenjena, a ostale očišćene."],
      },
    ],
  },

  "javni-objekti": {
    weight: 3,
    speed: 1.6,
    appeal: 0.8,
    downvoteShare: 0.12,
    genericImpact: false,
    details: [
      "Na tom mjestu se okuplja mnogo ljudi, posebno vikendom.",
      "Prostor oko objekta bi trebalo barem privremeno ograditi.",
    ],
    problems: [
      {
        titles: ["Oštećena ograda na mostu", "Nedostaje dio ograde na pješačkom mostu"],
        openings: [
          "Ograda na mostu je razlabavljena i pomjera se kada se neko nasloni.",
          "Na pješačkom mostu nedostaje dio ograde, a ispod je rijeka.",
        ],
        resolved: ["Ograda na mostu je popravljena.", "Postavljen je novi dio ograde na mostu."],
        hazard: true,
      },
      {
        titles: ["Grafiti na spomeniku", "Oštećena ploča na spomeniku"],
        openings: [
          "Na spomeniku su ispisani grafiti, a okolni prostor je zapušten.",
          "Spomenik je išaran grafitima, a ploča s natpisom je oštećena.",
        ],
        resolved: ["Grafiti su uklonjeni sa spomenika.", "Spomenik je očišćen, a ploča popravljena."],
      },
      {
        titles: ["Otpada fasada s javne zgrade", "Komadi maltera padaju na trotoar"],
        openings: [
          "S fasade javne zgrade otpadaju komadi maltera na trotoar ispod.",
          "S vijenca zgrade povremeno padaju komadi fasade.",
        ],
        resolved: ["Fasada je sanirana na oštećenom dijelu.", "Uklonjeni su labavi dijelovi fasade i postavljena zaštitna mreža."],
        hazard: true,
      },
      {
        titles: ["Oštećene stepenice ispred javnog objekta", "Klima se rukohvat na stepeništu"],
        openings: [
          "Na stepeništu prema ulazu nedostaju dijelovi gazišta.",
          "Betonske stepenice ispred ulaza su polomljene, a rukohvat se klima.",
        ],
        resolved: ["Stepenice su popravljene, a rukohvat učvršćen.", "Stepenište je sanirano."],
      },
      {
        titles: ["Oštećena česma na trgu", "Česma na trgu curi po pločniku"],
        openings: [
          "Kamena obloga česme na trgu je napukla.",
          "Ukrasna česma na trgu je oštećena i iz nje voda curi po pločniku.",
        ],
        resolved: ["Česma na trgu je popravljena.", "Obloga česme je sanirana."],
      },
    ],
  },

  pristupacnost: {
    weight: 4,
    speed: 2.2,
    appeal: 1,
    downvoteShare: 0.05,
    genericImpact: false,
    details: ["Problem svakodnevno pogađa i starije osobe.", "Ovo je jedini prilaz za kolica u ovom dijelu ulice."],
    problems: [
      {
        titles: ["Nema rampe na ulazu u javnu ustanovu", "Ulaz dostupan samo stepenicama"],
        openings: [
          "Na ulazu u ustanovu postoje samo stepenice, pa osobe u invalidskim kolicima ne mogu ući bez pomoći.",
          "Do ulaza vodi pet stepenika i nema ni rampe ni zvona za pomoć.",
        ],
        resolved: ["Na ulazu je postavljena rampa s rukohvatom.", "Izgrađena je pristupna rampa."],
      },
      {
        titles: ["Automobili parkirani na taktilnoj stazi", "Zauzeta taktilna staza na trotoaru"],
        openings: [
          "Taktilna staza na trotoaru je stalno zauzeta parkiranim automobilima.",
          "Vozila se svakodnevno parkiraju preko taktilne staze.",
        ],
        resolved: ["Postavljeni su stubići koji sprečavaju parkiranje na taktilnoj stazi.", "Uz taktilnu stazu postavljena je zaštitna ograda."],
      },
      {
        titles: ["Visok rubnjak na pješačkom prelazu", "Nije spušten ivičnjak na prelazu"],
        openings: [
          "Rubnjak na pješačkom prelazu nije spušten i osobe u kolicima ne mogu preći ulicu.",
          "Na prelazu je visok ivičnjak, pa se kolica moraju podizati.",
        ],
        resolved: ["Rubnjak na prelazu je spušten.", "Ivičnjak je oboren na oba kraja prelaza."],
      },
      {
        titles: ["Prestrma rampa za kolica", "Rampa bez rukohvata"],
        openings: [
          "Rampa je prestrma i bez rukohvata, pa je opasna i za invalidska kolica i za kolica za bebe.",
          "Rampa na ulazu je klizava i nema ogradu.",
        ],
        resolved: ["Rampa je produžena i dobila je rukohvat.", "Na rampu je postavljena protuklizna podloga i rukohvat."],
      },
      {
        titles: ["Ne radi lift u podzemnom prolazu", "Pokvaren lift za osobe s invaliditetom"],
        openings: [
          "Lift u podzemnom prolazu ne radi, pa osobe s invaliditetom nemaju drugog prilaza.",
          "Lift za osobe u kolicima već duže vrijeme stoji pokvaren.",
        ],
        resolved: ["Lift je popravljen i ponovo radi.", "Zamijenjen je pogonski dio lifta."],
      },
      {
        titles: ["Prepreke na taktilnoj stazi", "Panoi postavljeni preko staze za slijepe"],
        openings: [
          "Taktilnu stazu prekidaju stubovi i saksije.",
          "Na trotoaru su postavljeni reklamni panoi i saksije baš preko taktilne staze.",
        ],
        resolved: ["Prepreke su uklonjene s taktilne staze.", "Saksije i panoi su premješteni."],
      },
    ],
  },

  "buka-i-zagadjenje": {
    weight: 3,
    season: (m) => (winter(m) || m === 10 ? 1.5 : 1),
    speed: 1,
    appeal: 0.9,
    downvoteShare: 0.2,
    genericImpact: false,
    details: ["Stanari okolnih zgrada ne mogu otvoriti prozore.", "Djeca i stariji se žale na kašalj.", "Najgore je vikendom."],
    problems: [
      {
        titles: ["Noćna buka s gradilišta", "Radovi na gradilištu i poslije 22 sata"],
        openings: [
          "Na gradilištu se radi i poslije 22 sata, uz buku mašina i kamiona.",
          "Kamioni i mašine s gradilišta rade i u kasnim noćnim satima.",
        ],
        resolved: [
          "Inspekcija je izašla na teren i izvođaču naložila poštivanje kućnog reda.",
          "Izvođač radova je upozoren, a noćni radovi su obustavljeni.",
        ],
      },
      {
        titles: ["Gust dim iz dimnjaka u naselju", "Dim i miris paljevine svake večeri"],
        openings: [
          "Iz dimnjaka u naselju se svake večeri širi gust dim neugodnog mirisa.",
          "Kada padne mrak, cijelo naselje je u dimu koji nadražuje grlo.",
        ],
        resolved: [
          "Inspekcija je obišla objekat i naložila otklanjanje nepravilnosti.",
          "Utvrđen je izvor dima i vlasniku je naloženo da prestane ložiti otpad.",
        ],
      },
      {
        titles: ["Neugodan miris iz potoka", "Potok mutan i neobične boje"],
        openings: [
          "Iz potoka se širi neugodan miris, a voda je mutna i neobične boje.",
          "Voda u potoku je posljednjih dana zamućena i pjeni se.",
        ],
        resolved: ["Pronađen je i zatvoren nelegalan priključak otpadnih voda.", "Uzeti su uzorci vode, a izvor zagađenja je otklonjen."],
      },
      {
        titles: ["Spaljivanje otpada na otvorenom", "Neko pali smeće pored naselja"],
        openings: [
          "Na livadi pored naselja se redovno pali otpad, uključujući plastiku i gume.",
          "Skoro svake večeri neko pali smeće na praznom placu.",
        ],
        resolved: ["Lokacija je očišćena, a komunalna policija je pojačala nadzor.", "Otpad je uklonjen i postavljena je tabla zabrane."],
      },
      {
        titles: ["Mrlje nalik ulju na rijeci", "Zagađenje rijeke"],
        openings: [
          "Na površini rijeke se vide mrlje nalik ulju koje se šire niz tok.",
          "Uz obalu rijeke voda ima masne mrlje i jak miris nafte.",
        ],
        resolved: ["Izvor zagađenja je pronađen i saniran.", "Mrlje su uklonjene, a izvor zagađenja otklonjen."],
      },
      {
        titles: ["Glasna muzika iz ugostiteljskog objekta", "Buka iz kafića nakon ponoći"],
        openings: [
          "Muzika iz ugostiteljskog objekta je toliko glasna da se čuje i nakon ponoći.",
          "Svake noći do kasno se čuje glasna muzika s terase lokala.",
        ],
        resolved: [
          "Inspekcija je izmjerila nivo buke i vlasniku izrekla mjere.",
          "Vlasnik objekta je upozoren i muzika se više ne čuje nakon dozvoljenog vremena.",
        ],
      },
    ],
  },

  ostalo: {
    weight: 3,
    speed: 1,
    appeal: 0.6,
    downvoteShare: 0.18,
    genericImpact: false,
    details: ["Prolaznici i stanari svakodnevno nailaze na ovaj problem."],
    problems: [
      {
        titles: ["Napušteno vozilo na parkingu", "Olupina automobila mjesecima na parkingu"],
        openings: [
          "Na parkingu mjesecima stoji napušteno vozilo bez tablica, zarđalo i s razbijenim staklima.",
          "Olupina automobila zauzima parking mjesto i oko nje se skuplja smeće.",
        ],
        resolved: ["Napušteno vozilo je uklonjeno.", "Vozilo je odvezeno, a parking očišćen."],
      },
      {
        titles: ["Oštećen poštanski sandučić", "Razvaljen poštanski sandučić na uglu"],
        openings: [
          "Poštanski sandučić na uglu je oštećen i vrata se ne mogu zatvoriti.",
          "Poštanski sandučić je razvaljen i pošiljke mogu ispasti.",
        ],
        resolved: ["Vlasnik sandučića je obaviješten i sandučić je zamijenjen.", "Sandučić je popravljen."],
      },
      {
        titles: ["Psi lutalice kod škole", "Čopor pasa na igralištu"],
        openings: [
          "Ispred škole se svakodnevno okuplja nekoliko pasa lutalica i djeca se boje proći.",
          "Na igralištu se zadržava čopor pasa lutalica.",
        ],
        resolved: ["Higijeničarska služba je zbrinula pse u prihvatilište.", "Psi su zbrinuti, a lokacija se redovno obilazi."],
      },
      {
        titles: ["Reklamni pano se ljulja na vjetru", "Labav reklamni pano iznad trotoara"],
        openings: [
          "Veliki reklamni pano se na vjetru ljulja i čini se da nije dobro pričvršćen.",
          "Pano iznad trotoara je nagnut, a jedan nosač je pukao.",
        ],
        resolved: ["Pano je uklonjen do sanacije nosača.", "Nosači panoa su učvršćeni."],
        hazard: true,
      },
      {
        titles: ["Kiosk zauzima cijeli trotoar", "Pješaci zbog kioska idu kolovozom"],
        openings: [
          "Kiosk je postavljen tako da zauzima cijeli trotoar, pa pješaci moraju na kolovoz.",
          "Između kioska i ivice trotoara ne može proći ni pješak s kolicima.",
        ],
        resolved: ["Kiosk je pomjeren i trotoar je ponovo prohodan.", "Vlasniku je naloženo premještanje kioska."],
      },
      {
        titles: ["Oštećena oglasna tabla", "Srušena oglasna tabla u naselju"],
        openings: ["Staklo na oglasnoj tabli je razbijeno.", "Oglasna tabla je srušena i leži pored staze."],
        resolved: ["Oglasna tabla je popravljena.", "Postavljena je nova oglasna tabla."],
      },
    ],
  },
};

export const DURATION_DETAILS: readonly string[] = [
  "Stanje je ovakvo već dvije sedmice.",
  "Problem traje od prošlog mjeseca.",
  "Ovako je već nekoliko dana.",
  "Primijetili smo to početkom sedmice.",
  "Stanje je iz dana u dan sve gore.",
  "Ovo traje duže od mjesec dana.",
];

export const IMPACT_DETAILS: readonly string[] = [
  "Djeca idu ovuda u školu.",
  "Ulicom svakodnevno prolazi mnogo pješaka.",
  "U blizini je ambulanta, pa ovuda prolaze i starije osobe.",
  "Ovuda prolaze i roditelji s kolicima.",
  "Lokacija je u blizini vrtića.",
  "Odmah pored je stajalište gradskog prevoza.",
];

export const CLOSINGS: readonly string[] = [
  "Molim da se problem riješi što prije.",
  "Hvala unaprijed na brzoj reakciji.",
  "Bilo bi dobro da neko izađe na teren i pogleda.",
  "Molimo nadležnu službu da reaguje.",
  "Nadam se brzom rješenju.",
  "Molim nadležne da provjere stanje na terenu.",
];

/** Generic location hints for `location_note`. No named businesses, no house numbers. */
export const LOCATION_NOTES: readonly string[] = [
  "Kod raskrsnice",
  "Iza zgrade, prema garažama",
  "Kod ulaza u park",
  "Pored autobuskog stajališta",
  "Preko puta škole",
  "Kod ulaza u dvorište",
  "Uz parking",
  "Na uglu ulice",
];
