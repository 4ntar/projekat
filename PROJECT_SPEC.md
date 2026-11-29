# MASTER PROMPT — MOJGRAD.BA

Next-Generation Citizen Engagement & Smart City Platform

> This file holds the original project specification exactly as the project owner provided it on 2026-11-29.
> The owner's later addition is in **Addendum A** at the end. Interpretation, gap analysis and design decisions are in `docs/`.

## 1. ROLE AND RESPONSIBILITY

Preuzmi ulogu multidisciplinarnog senior engineering i product development tima koji uključuje:

- Senior Software Architect
- Senior Backend Engineer
- Senior Frontend Engineer
- Senior UI/UX Designer
- Product Designer
- Database Engineer
- Application Security Engineer
- GIS Engineer
- Quality Assurance Engineer
- DevOps Engineer

Tvoj zadatak je projektovati i implementirati profesionalnu, modernu, sigurnu, skalabilnu i vizuelno izuzetno kvalitetnu full-stack web aplikaciju namijenjenu građanima Bosne i Hercegovine.

Aplikacija ne smije izgledati kao generičan studentski projekat, generičan administrativni dashboard, gotov Bootstrap template ili površno generisana AI aplikacija.

Konačni proizvod treba izgledati kao ozbiljan evropski GovTech startup, odnosno digitalna platforma za unapređenje urbanog života, građanskog angažmana i transparentnosti lokalnih institucija.

Svaka funkcionalnost mora imati jasno definisanu poslovnu svrhu.

## 2. PROJECT IDENTITY

Privremeni naziv: MojGrad.ba

Product category: Civic Technology / GovTech / Smart City Platform

Primary slogan:

„Bolji grad počinje od nas.“

Secondary slogans:

- Tvoj grad. Tvoj glas. Tvoja promjena.
- Male prijave. Velike promjene.
- Zajedno gradimo bolje mjesto za život.
- Primijeti. Prijavi. Promijeni.

Aplikacija treba promovirati osjećaj zajedništva, građanske odgovornosti, pripadnosti lokalnoj zajednici, transparentnosti i pozitivnih društvenih promjena.

Ne smije stvarati dojam platforme namijenjene isključivo kritikovanju gradskih vlasti. Fokus je na konstruktivnom rješavanju konkretnih problema.

## 3. CORE PRODUCT VISION

Razviti centralizovanu digitalnu platformu putem koje građani mogu:

- Prijaviti komunalne i infrastrukturne probleme.
- Fotografisati ili učitati dokaz problema.
- Označiti preciznu lokaciju problema na mapi.
- Pregledati postojeće probleme u svom gradu.
- Glasati za probleme kojima treba dati prioritet.
- Komentarisati i dopunjavati prijave.
- Pratiti status rješavanja problema.
- Primati relevantne obavijesti.
- Predlagati građanske inicijative.
- Pratiti lokalne vijesti.
- Pregledati transparentnu statistiku rada lokalne zajednice.
- Učestvovati u unapređenju svog grada.

Platforma treba omogućiti ovlaštenim predstavnicima gradskih službi da pregledavaju, organizuju, analiziraju i administriraju prijavljene probleme.

Dugoročno, aplikacija treba biti spremna za saradnju s općinama, gradovima, komunalnim preduzećima i nevladinim organizacijama.

U demonstracijskoj verziji jasno označiti da gradske službe i njihovi nalozi predstavljaju simulaciju, osim ako postoji stvarna institucionalna saradnja.

## 4. GEOGRAPHICAL SCOPE

Inicijalna verzija aplikacije namijenjena je većim urbanim sredinama Bosne i Hercegovine:

- Sarajevo
- Tuzla
- Banja Luka
- Mostar
- Zenica
- Bihać
- Bijeljina
- Brčko
- Prijedor
- Doboj
- Trebinje

Arhitektura mora omogućiti jednostavno dodavanje novih gradova, općina, mjesnih zajednica i naselja bez izmjene osnovne poslovne logike.

Svaki grad treba imati:

- Naziv.
- Jedinstveni slug.
- Opis.
- Cover fotografiju.
- Geografske koordinate centra.
- Početni zoom level mape.
- Administrativne jedinice, gdje je primjenjivo.
- Informacije o lokalnim službama.
- Poseban news feed.
- Posebnu statistiku.
- Posebnu listu prijavljenih problema.
- Poseban gradski profil.

Korisnik prilikom registracije može odabrati svoj primarni grad, ali može pregledavati i druge gradove.

Ne pretpostavljati da su svi gradovi, općine i naselja administrativno organizovani na identičan način.

## 5. MANDATORY TECHNOLOGY STACK

### Frontend

Koristiti:

- React
- TypeScript u strict režimu
- Vite
- Tailwind CSS
- shadcn/ui
- Radix UI
- Motion, ranije poznat kao Framer Motion
- Lucide Icons
- React Router
- TanStack Query
- React Hook Form
- Zod
- Recharts
- Leaflet ili React Leaflet

Koristiti biblioteke samo kada postoji stvarna tehnička potreba. Izbjegavati nepotrebne dependencyje i preklapanje odgovornosti.

### Backend

Koristiti:

- Node.js
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- REST API
- Zod validation
- Argon2id password hashing
- Sigurnu session-based autentifikaciju
- Structured logging
- Centralized error handling
- OpenAPI/Swagger dokumentaciju

Backend mora biti modularan, testabilan i jasno organizovan.

### Database

Koristiti PostgreSQL kao primarni i autoritativni izvor podataka.

Za jednostavnu početnu implementaciju koristiti latitude i longitude polja. Predvidjeti mogućnost korištenja PostGIS ekstenzije za napredne prostorne upite kada to opravdaju zahtjevi.

### Infrastructure

Koristiti:

- Docker
- Docker Compose
- Git i GitHub
- GitHub Actions
- Environment variables
- Odvojeno development i production okruženje

Za fotografije koristiti storage abstraction koja podržava lokalni development storage i produkcijski object storage kompatibilan sa S3.

Redis je opcionalan i treba ga uvoditi samo za konkretne potrebe poput distribuiranog rate limitinga, cachiranja ili pozadinskih poslova.

## 6. APPLICATION ARCHITECTURE

Implementirati modular monolith arhitekturu.

Razdvojiti sljedeće funkcionalne module:

- Authentication
- Users
- Cities
- Municipalities
- Reports
- Categories
- Voting
- Comments
- Report Images
- Report Status History
- Notifications
- Analytics
- Local News
- Citizen Initiatives
- Moderation
- Administration
- Audit Logs

Backend treba slijediti jasnu podjelu odgovornosti između routes, controllers, services, validation schemas i data access sloja.

Frontend treba biti organizovan prema funkcionalnim modulima, uz odvojene reusable UI komponente, layouts, hooks, API clients i types.

Ne implementirati mikroservise bez opravdanog razloga.

Cjelokupni sistem mora biti jednostavan za pokretanje, održavanje i dalje proširivanje.

## 7. USER ROLES AND AUTHORIZATION

Implementirati Role-Based Access Control, uz provjeru vlasništva nad resursima i pripadnosti gradu.

### Guest

Neregistrovani korisnik može:

- Pregledavati javne prijave.
- Pregledavati interaktivnu mapu.
- Pregledavati gradove.
- Pregledavati javnu statistiku.
- Čitati lokalne vijesti.
- Pregledavati javne građanske inicijative.

Ne može prijavljivati probleme, glasati ili komentarisati.

### Citizen

Registrovani građanin može:

- Kreirati prijavu.
- Uređivati vlastitu prijavu u skladu s pravilima statusa.
- Dodavati fotografije.
- Glasati.
- Komentarisati.
- Pratiti prijave.
- Sačuvati prijave.
- Kreirati građanske inicijative.
- Upravljati vlastitim profilom.
- Primati obavijesti.
- Prijavljivati neprimjeren sadržaj.

### Municipal Officer

Ovlašteni predstavnik gradske službe može:

- Pregledavati prijave dodijeljene svom gradu.
- Klasifikovati prijave.
- Mijenjati operativne statuse.
- Dodjeljivati probleme odgovarajućoj službi.
- Objavljivati službene odgovore.
- Postavljati procijenjeni rok rješavanja.
- Dodavati dokaze o izvršenim radovima.
- Pregledavati gradsku analitiku.

Ne smije imati pristup administrativnim operacijama drugih gradova.

### Moderator

Moderator može:

- Pregledavati prijavljeni sadržaj.
- Sakrivati neprimjeren sadržaj.
- Identifikovati spam i duplikate.
- Rješavati prijave zloupotrebe.
- Evidentirati razloge moderacijskih odluka.

### Super Admin

Super administrator može upravljati gradovima, kategorijama, korisničkim ulogama, konfiguracijom platforme, moderacijom, sistemskom statistikom i audit logovima.

Korisnici ne smiju sami dodjeljivati privilegovane uloge.

Sve autorizacijske provjere moraju se izvršavati na backendu.

## 8. AUTHENTICATION AND USER PROFILE

Implementirati:

- Registraciju.
- Prijavu.
- Odjavu.
- Email verification, gdje postoji konfigurisan email provider.
- Forgot password.
- Reset password.
- Session expiration.
- Sigurno upravljanje korisničkim sesijama.
- Zaštitu od brute-force napada.

Autentifikacija mora koristiti sigurne HttpOnly cookies, odgovarajući SameSite policy, Secure flag u produkciji i CSRF zaštitu gdje je potrebna.

Korisnički profil treba prikazivati:

- Profilnu fotografiju.
- Display name.
- Primarni grad.
- Datum pridruživanja.
- Broj kreiranih prijava.
- Broj riješenih problema koje je korisnik prijavio.
- Broj podržanih inicijativa.
- Historiju aktivnosti.
- Sačuvane prijave.

Email adresa i ostali privatni podaci ne smiju biti javno dostupni.

Dizajnirati opcionalni community contribution sistem s nenametljivim priznanjima za konstruktivan doprinos zajednici.

Ne nagrađivati korisnike samo na osnovu količine prijava jer to može motivisati spam.

## 9. ISSUE REPORTING SYSTEM

Prijava gradskih problema predstavlja centralnu funkcionalnost aplikacije.

### Problem categories

Implementirati sljedeće kategorije:

- Oštećenja cesta.
- Udarne rupe.
- Pokvarena javna rasvjeta.
- Divlje deponije.
- Neodvezen otpad.
- Oštećeni trotoari.
- Problemi s vodovodom.
- Problemi s kanalizacijom.
- Oštećena autobuska stajališta.
- Problemi sa saobraćajnom signalizacijom.
- Oštećena dječija igrališta.
- Zapuštene zelene površine.
- Oštećene javne klupe.
- Nepristupačnost osobama s invaliditetom.
- Oštećenja javnih objekata.
- Buka i zagađenje.
- Ostali komunalni problemi.

Svaka kategorija mora imati svoj naziv, ikonu, opis i konzistentan vizuelni identitet.

### Report creation flow

Kreiranje prijave mora biti izuzetno intuitivno i optimizovano za mobilne uređaje.

Implementirati proces u nekoliko kratkih koraka:

**Step 1 — Category selection**

Korisnik odabire vrstu problema putem vizuelnih category cards.

**Step 2 — Problem description**

Korisnik unosi naslov i opis problema.

Prikazivati korisne primjere i smjernice bez preopterećivanja interfejsa.

**Step 3 — Photo evidence**

Omogućiti direktno fotografisanje na podržanim mobilnim uređajima ili učitavanje postojećih fotografija.

Omogućiti preview, uklanjanje, kompresiju i validaciju fotografija.

**Step 4 — Location**

Korisnik može koristiti trenutnu lokaciju, ručno odabrati tačku na mapi ili pretražiti adresu.

Lokacija se smije koristiti tek nakon odgovarajuće korisničke dozvole.

**Step 5 — Similar reports**

Prije objavljivanja prikazati potencijalno slične postojeće prijave na osnovu kategorije, blizine lokacije i tekstualne sličnosti.

Korisniku ponuditi mogućnost podržavanja postojeće prijave umjesto kreiranja duplikata.

**Step 6 — Review and submit**

Prikazati kompletan pregled prijave i omogućiti konačno potvrđivanje.

Nakon uspješne prijave prikazati potvrdu, identifikator prijave i opciju praćenja statusa.

Sačuvati privremeni draft ukoliko korisnik slučajno napusti proces prijavljivanja.

Ne predstavljati aplikaciju kao servis za hitne slučajeve. Za neposrednu opasnost prikazati odgovarajuću uputu za kontaktiranje nadležnih službi.

## 10. REPORT LIFECYCLE AND STATUS SYSTEM

Svaki problem mora imati jasno definisan životni ciklus:

- SUBMITTED — Prijava zaprimljena.
- UNDER_REVIEW — Prijava se razmatra.
- VERIFIED — Problem potvrđen.
- PLANNED — Rješavanje planirano.
- IN_PROGRESS — Radovi u toku.
- RESOLVED — Problem riješen.
- REJECTED — Prijava odbijena uz obrazloženje.
- DUPLICATE — Prijava povezana s postojećim problemom.
- REOPENED — Problem ponovo otvoren.

Implementirati validirane status transitions.

Građanin ne smije proizvoljno postaviti status problema na RESOLVED ili VERIFIED.

Za svaku promjenu statusa evidentirati:

- Prethodni status.
- Novi status.
- Korisnika koji je izvršio promjenu.
- Datum i vrijeme.
- Obrazloženje.
- Opcionalne fotografije ili dokumentaciju.

Na stranici prijave prikazati vizuelni timeline koji građaninu omogućava da jasno razumije napredak.

Nakon rješavanja problema građani mogu potvrditi da je problem zaista riješen ili dostaviti obrazloženi zahtjev za ponovno razmatranje.

Ponovno otvaranje mora biti kontrolisano pravilima i ovlaštenjima.

## 11. INTERACTIVE CITY MAP

Interaktivna mapa mora predstavljati jednu od najvažnijih funkcionalnosti platforme.

Koristiti Leaflet i odgovarajući map tile provider.

Poštovati OpenStreetMap attribution i pravila korištenja odabranog map tile i geocoding providera.

### Map features

Implementirati:

- Markere problema.
- Različite boje markera prema statusu.
- Ikone prema kategoriji problema.
- Marker clustering.
- Dynamic map loading.
- Filtriranje po kategoriji.
- Filtriranje po statusu.
- Filtriranje po datumu.
- Filtriranje po gradu.
- Pretragu lokacija.
- Locate me funkcionalnost.
- Reset map view.
- Prikaz problema u blizini.
- Opcionalni heatmap prikaz.

Klikom na marker otvoriti moderan preview card koji prikazuje:

- Fotografiju problema.
- Naslov.
- Kategoriju.
- Lokaciju.
- Status.
- Broj glasova.
- Datum prijavljivanja.
- Link prema detaljima prijave.

Na mobilnim uređajima koristiti bottom sheet umjesto velikih popup prozora koji zaklanjaju mapu.

Na desktop uređajima koristiti split-view:

- Lijevo filtrirana lista problema.
- Desno velika interaktivna mapa.

Mapa i lista moraju biti međusobno sinhronizovane.

Klik na problem u listi fokusira odgovarajući marker. Klik na marker označava odgovarajući problem u listi.

Implementirati backend spatial ili bounding-box queries tako da frontend ne preuzima sve prijave iz cijele države.

## 12. COMMUNITY VOTING SYSTEM

Svaka javna prijava mora imati mogućnost upvote i downvote glasanja.

Implementirati sljedeća pravila:

- Jedan korisnik može imati najviše jedan aktivni glas po prijavi.
- Korisnik može promijeniti svoj glas.
- Korisnik može ukloniti svoj glas.
- Neregistrovani korisnici ne mogu glasati.
- Glasovi se moraju sačuvati u bazi.
- Database constraints moraju spriječiti dupliranje glasova.
- Backend mora sigurno obraditi istovremene zahtjeve.
- Implementirati optimistic UI uz rollback ako API zahtjev ne uspije.

Downvote ne smije automatski dovesti do uklanjanja prijave.

Objasniti da glasanje predstavlja mišljenje zajednice o relevantnosti ili prioritetu problema, a ne potvrdu njegove autentičnosti.

### Community priority score

Razviti transparentan sistem rangiranja problema koji može uzeti u obzir:

- Broj pozitivnih glasova.
- Broj negativnih glasova.
- Starost neriješenog problema.
- Kategoriju problema.
- Potvrđenu ozbiljnost problema.

Razlikovati popularnost problema od njegove stvarne operativne hitnosti.

Opasan infrastrukturni problem s malim brojem glasova ne smije biti zanemaren zbog popularnijeg, ali manje ozbiljnog problema.

## 13. COMMUNITY FEED

Implementirati moderan community feed inspirisan najboljim funkcionalnim principima društvenih platformi, ali bez kopiranja njihovog vizuelnog identiteta.

Feed treba podržavati:

- Najnovije prijave.
- Najpodržanije prijave.
- Probleme u blizini.
- Nedavno riješene probleme.
- Prijave u korisnikovom gradu.
- Prijave prema kategorijama.
- Sačuvane prijave.
- Pretragu.

Svaka report card treba prikazivati fotografiju, naslov, lokaciju, vrijeme objavljivanja, status, kategoriju, glasove, komentare i akciju za pregled detalja.

Osigurati skeleton loading, empty states, error states, responsive layout i stabilno učitavanje sadržaja.

Aplikacija mora prikazivati i pozitivne rezultate, a ne samo probleme.

Posebno istaknuti sekciju „Uspješno riješeni problemi“.

## 14. COMMENTS AND DISCUSSION

Implementirati sistem komentara koji omogućava građanima da:

- Dopune informacije o problemu.
- Podijele korisna zapažanja.
- Postavljaju relevantna pitanja.
- Obavijeste zajednicu o promjenama.
- Prijave neprimjeren sadržaj.

Podržati:

- Uređivanje vlastitih komentara.
- Brisanje vlastitih komentara.
- Ograničenu strukturu odgovora.
- Moderaciju.
- Oznaku službenog odgovora predstavnika grada.

Službeni odgovori moraju biti vizuelno prepoznatljivi.

Ne dozvoljavati nesigurno renderovanje korisničkog HTML sadržaja.

## 15. SMART CITY ANALYTICS

Implementirati poseban analitički modul koji pruža transparentan pregled stanja grada.

Analitika mora biti zasnovana na stvarnim podacima iz baze.

Ne koristiti nasumične brojeve, lažne procente ili hardkodirane rezultate kao stvarnu analitiku.

### Public city analytics

Prikazivati:

- Ukupan broj prijavljenih problema.
- Broj aktivnih problema.
- Broj riješenih problema.
- Broj problema u procesu rješavanja.
- Prosječno vrijeme rješavanja.
- Medijalno vrijeme rješavanja.
- Resolution rate.
- Najčešće kategorije problema.
- Najaktivnije mjesne zajednice.
- Kretanje broja prijava kroz vrijeme.
- Kretanje broja riješenih problema kroz vrijeme.
- Geografsku koncentraciju problema.

### Data visualization

Koristiti:

- Line charts.
- Bar charts.
- Donut charts.
- Geographic heatmaps.
- Trend indicators.
- Time-series comparisons.
- KPI cards.

Omogućiti vremenske filtere za posljednjih 7 dana, 30 dana, 90 dana i godinu, kao i prilagođeni period.

Za svaki KPI dokumentovati način izračunavanja.

Primjer: Resolution rate za odabranu grupu prijava predstavlja udio riješenih prijava među validnim prijavama iz te grupe. Duplikate i odbijene prijave prikazivati odvojeno.

Ako nema dovoljno podataka, prikazati odgovarajući empty state.

### Municipal analytics

Ovlaštenim predstavnicima grada omogućiti dodatni pregled:

- Prosječne starosti neriješenih problema.
- Workload po odgovornoj službi.
- Broja problema po kategorijama.
- Problema koji dugo čekaju odgovor.
- Rokova rješavanja.
- Sedmičnog i mjesečnog napretka.
- Izvoza statistike u CSV format.

### City Health Index — optional advanced feature

Osmisliti transparentan kompozitni indikator uspješnosti rješavanja prijavljenih problema.

Indikator ne smije biti predstavljen kao objektivna ocjena ukupnog kvaliteta života u gradu.

Prikazati metodologiju, ograničenja, količinu dostupnih podataka i razloge promjene rezultata.

## 16. LOCAL NEWS INTEGRATION

Implementirati sekciju „Vijesti iz mog grada“.

Aplikacija treba integrisati relevantne lokalne vijesti putem dozvoljenih news API-ja, RSS feedova ili javno dostupnih izvora koji omogućavaju takvo korištenje.

Prioritet dati:

- Lokalnim gradskim portalima.
- Službenim gradskim obavijestima.
- Informacijama komunalnih službi.
- Najavama infrastrukturnih radova.
- Informacijama o zatvaranju saobraćajnica.
- Ekološkim i društvenim događajima.
- Građanskim i humanitarnim inicijativama.

Svaka vijest treba sadržavati naslov, dozvoljeni kratki opis, izvor, datum objave, grad i link prema originalnom članku.

Fotografije prikazivati samo ako ih izvor dozvoljava za takvu upotrebu.

Ne kopirati kompletne članke.

Implementirati news provider abstraction kako bi bilo moguće zamijeniti ili dodati različite izvore bez izmjene ostatka sistema.

Eksterne API ključeve čuvati isključivo na backendu.

Implementirati:

- Periodično osvježavanje.
- Caching.
- Deduplication.
- Request timeouts.
- Ograničavanje broja zahtjeva.
- Graceful failure.
- Evidenciju posljednjeg uspješnog osvježavanja.

Ako vanjski izvor nije dostupan, ostatak aplikacije mora nastaviti normalno funkcionisati.

Za demonstraciju koristiti jasno označene demo vijesti ako nije dostupan odgovarajući stvarni izvor.

Ne izmišljati API endpointove, RSS izvore ili aktuelne vijesti.

## 17. CITIZEN INITIATIVES

Implementirati opcionalni modul građanskih inicijativa.

Omogućiti korisnicima predlaganje aktivnosti kao što su:

- Čišćenje lokalnog parka.
- Sadnja drveća.
- Uređenje igrališta.
- Obnova javnih površina.
- Poboljšanje pristupačnosti.
- Volonterske akcije.
- Ekološke kampanje.

Svaka inicijativa može imati naslov, opis, cilj, lokaciju, organizatora, datum aktivnosti, fotografije, broj podržavalaca i status.

Omogućiti podržavanje inicijative i prijavu za učešće.

Razlikovati inicijative od prijava problema.

Jasno označiti organizatora i činjenicu da inicijativa nije službeno odobrena ako takvo odobrenje ne postoji.

## 18. NOTIFICATION SYSTEM

Implementirati in-app notifications.

Obavijesti se mogu kreirati kada:

- Prijava korisnika promijeni status.
- Gradska služba odgovori na prijavu.
- Neko odgovori na komentar korisnika.
- Praćeni problem bude riješen.
- Inicijativa koju korisnik prati dobije važnu izmjenu.

Omogućiti unread counter, označavanje obavijesti kao pročitane, pregled historije i postavke obavijesti.

Email i Web Push obavijesti tretirati kao dodatnu funkcionalnost nakon stabilne implementacije osnovnog notification sistema.

Ne slati nepotrebne obavijesti.

## 19. MUNICIPAL ADMINISTRATION DASHBOARD

Kreirati poseban workspace za ovlaštene gradske službenike.

Dashboard treba sadržavati:

- Overview.
- Incoming reports.
- Assigned reports.
- Report management.
- Status management.
- Interactive operational map.
- Analytics.
- Moderation queue, prema ovlaštenjima.
- Activity history.

Omogućiti pretragu, filtere i organizaciju prijava prema statusu, prioritetu, kategoriji, lokaciji i starosti.

Omogućiti dodjeljivanje problema odgovornoj službi.

Za svaku administrativnu akciju prikazati odgovarajući confirmation dialog ako postoji mogućnost ozbiljnih posljedica.

Administrativni dashboard mora imati zaseban layout, ali koristiti isti dizajnerski sistem kao građanska aplikacija.

## 20. SUPER ADMIN DASHBOARD

Implementirati centralni administrativni panel za:

- Upravljanje gradovima.
- Upravljanje administrativnim jedinicama.
- Upravljanje korisnicima.
- Upravljanje ulogama.
- Upravljanje kategorijama.
- Upravljanje news providerima.
- Pregled sistemskih statistika.
- Pregled sadržaja označenog za moderaciju.
- Pregled audit logova.

Audit log treba evidentirati sigurnosno i poslovno značajne administrativne akcije.

Ne dozvoljavati običnim administratorima proizvoljno uređivanje ili uklanjanje audit historije.

## 21. UI/UX DESIGN PHILOSOPHY

Dizajn je jedan od najvažnijih kriterija uspješnosti ovog projekta.

Aplikacija mora biti mobile-first, intuitivna, moderna, funkcionalna, pristupačna i emocionalno povezana s lokalnom zajednicom.

Korisnik treba moći razumjeti glavnu svrhu aplikacije u nekoliko sekundi.

Dizajn treba biti inspirisan kvalitetom i principima proizvoda kao što su Linear, Airbnb, Apple Maps, Notion, Stripe i moderne evropske civic-tech platforme.

Ne kopirati njihove interfejse. Izgraditi originalan vizuelni identitet.

### Visual identity

Koristiti kombinaciju prirodnih i urbanih tonova:

- Primary: #176B53
- Dark forest: #103F35
- Background: #F6F8F7
- Surface: #FFFFFF
- Primary text: #172521
- Secondary text: #64746E
- Success: #16865C
- Warning: #D97706
- Error: #DC2626
- Information: #2563EB

Boje koristiti kao početni dizajnerski pravac. Prilagoditi nijanse radi pristupačnosti i odgovarajućeg kontrasta.

Dizajn treba komunicirati povjerenje, prirodu, zajedništvo, sigurnost, čist okoliš i transparentnost.

### Typography

Koristiti kvalitetan moderan sans-serif font, poput Inter ili Manrope.

Font mora podržavati bosanske znakove č, ć, ž, š i đ.

Uspostaviti jasnu tipografsku hijerarhiju.

### Design system

Definisati centralizovane design tokens za:

- Colors.
- Typography.
- Spacing.
- Border radius.
- Shadows.
- Elevation.
- Breakpoints.
- Animation durations.
- Component states.

Koristiti konzistentne komponente.

Preferirati umjerene border-radius vrijednosti, suptilne sjene, uredan spacing, jasne vizuelne hijerarhije i kvalitetne fotografije bosanskohercegovačkih gradova.

Koristiti isključivo vlastite, generisane ili odgovarajuće licencirane fotografije, uz jasno označavanje ilustrativnih prikaza kada je potrebno.

Izbjegavati:

- Pretjerani glassmorphism.
- Nepotrebne gradijente.
- Prekomjerne animacije.
- Generičke stock ilustracije.
- Previše kartica s identičnim izgledom.
- Pretjerano zaobljene elemente.
- Vizuelni nered.
- Dekoracije bez funkcionalne svrhe.

## 22. MOBILE-FIRST EXPERIENCE

Aplikacija prvenstveno treba biti prilagođena korištenju putem mobilnog telefona.

Implementirati bottom navigation:

- Početna.
- Mapa.
- Prijavi.
- Aktivnosti.
- Profil.

Akcija „Prijavi“ treba biti centralna i jasno istaknuta.

Implementirati:

- Touch-friendly controls.
- Bottom sheets.
- Sticky action buttons.
- Mobile camera integration.
- Responsive forms.
- Safe area support.
- Swipe-friendly image galleries.
- Jasne confirmation states.
- Prilagođavanje manjim ekranima.
- Navigaciju bez horizontalnog scrollanja.

Glavne akcije trebaju biti dostupne palcem.

Interaktivni elementi moraju imati dovoljno velike touch targete, uz cilj od najmanje 44 × 44 CSS piksela za ključne kontrole.

Na desktop uređajima iskoristiti dodatni prostor kroz sidebar navigaciju, proširene mape i multi-column layouts.

Ne kreirati samo desktop aplikaciju koja se naknadno smanjuje na mobilnu širinu.

## 23. HOMEPAGE DESIGN

Početna stranica mora izgledati kao ulaz u živu digitalnu zajednicu.

### Header

Sadržavati logo, city selector, pretragu, obavijesti i profil korisnika.

### Hero section

Prikazati kvalitetnu fotografiju odabranog grada.

Naslov:

„Zajedno za ljepši [naziv grada].“

Podnaslov:

„Prijavi probleme, podrži promjene i učestvuj u stvaranju bolje zajednice.“

Primary CTA: Prijavi problem.

Secondary CTA: Istraži mapu.

### City pulse

Prikazati sažetak stvarnih gradskih podataka:

- Aktivni problemi.
- Riješeni problemi.
- Problemi u procesu rješavanja.
- Aktivne inicijative.

### Nearby issues

Prikazati relevantne probleme u blizini korisnika ako je dao dozvolu za lokaciju.

U suprotnom prikazati probleme iz odabranog grada.

### Community priorities

Prikazati prijave kojima zajednica daje najveću podršku.

### Interactive map preview

Prikazati pregled problema na gradskoj mapi.

### Positive impact

Prikazati nedavno riješene probleme, opcionalne before/after fotografije i konkretne rezultate rada zajednice.

### Local news

Prikazati relevantne vijesti iz odabranog grada.

### Community initiatives

Prikazati aktivne građanske i volonterske inicijative, ako je modul implementiran.

### Footer

Sadržavati informacije o projektu, kontakt, privatnost, pravila korištenja, izvore podataka i map attribution.

## 24. REQUIRED APPLICATION PAGES

Implementirati sljedeće stranice:

1. Landing page.
2. Login.
3. Register.
4. Forgot password.
5. City selection.
6. Personalized home.
7. Interactive map.
8. Community feed.
9. Report details.
10. Create report.
11. Edit report.
12. City overview.
13. City analytics.
14. Resolved issues.
15. Local news.
16. Notifications.
17. User profile.
18. My reports.
19. Saved reports.
20. Account settings.
21. Privacy policy.
22. Terms of use.
23. Municipal dashboard.
24. Municipal report management.
25. Municipal analytics.
26. Super admin dashboard.
27. Moderation page.
28. Not found page.
29. Access denied page.

Ukoliko se implementira modul građanskih inicijativa, dodati listu inicijativa, detalje inicijative i kreiranje inicijative.

Svaka stranica mora imati funkcionalan layout, stvarne interakcije i odgovarajuće loading, error i empty states.

## 25. MICROINTERACTIONS AND MOTION

Koristiti Motion za pažljivo odabrane animacije.

Implementirati:

- Suptilne page transitions.
- Button feedback.
- Smooth bottom-sheet transitions.
- Vote feedback animations.
- Animated filter transitions.
- Progress indicator animations.
- Success confirmation.
- Skeleton loading.
- Suptilne card hover efekte.
- Image gallery transitions.

Animacije moraju unapređivati korisničko iskustvo, a ne služiti kao demonstracija biblioteke.

Poštovati prefers-reduced-motion postavku korisnika.

Ne koristiti animacije koje usporavaju učitavanje, ometaju čitanje ili blokiraju glavne interakcije.

## 26. DATABASE DESIGN

Projektovati normalizovan relacioni model podataka.

Razmotriti sljedeće entitete:

- User
- Session
- City
- Municipality
- Settlement
- MunicipalDepartment
- CityStaffMembership
- Category
- Report
- ReportImage
- ReportVote
- ReportComment
- ReportStatusHistory
- ReportAssignment
- SavedReport
- ReportFollower
- Notification
- NewsSource
- NewsArticle
- CitizenInitiative
- InitiativeSupport
- InitiativeParticipant
- ModerationReport
- AuditLog

Svaki entitet mora imati jasno definisanu odgovornost, primarne i strane ključeve te odgovarajuće constraints.

Report model treba obuhvatiti identifikator, autora, grad, kategoriju, naslov, opis, lokaciju, status, vrijeme kreiranja i izmjene.

Implementirati:

- Unique constraints.
- Referential integrity.
- Database indexes.
- Composite indexes gdje su opravdani.
- Database migrations.
- Seed scripts.
- Transakcije za povezane poslovne operacije.
- Jasno definisana pravila brisanja i arhiviranja.
- Konzistentno upravljanje vremenskim podacima.

Posebno obratiti pažnju na indekse za filtriranje prijava prema gradu, statusu, kategoriji, datumu i geografskim koordinatama.

Ne uvoditi denormalizaciju bez obrazloženja.

Kreirati ER dijagram i dokumentovati odnose između entiteta.

## 27. REST API DESIGN

Implementirati jasno strukturiran i verzioniran REST API.

Predložene resource grupe:

- /api/v1/auth
- /api/v1/users
- /api/v1/cities
- /api/v1/municipalities
- /api/v1/categories
- /api/v1/reports
- /api/v1/comments
- /api/v1/notifications
- /api/v1/analytics
- /api/v1/news
- /api/v1/initiatives
- /api/v1/moderation
- /api/v1/admin

Primjeri operacija:

- GET /api/v1/reports
- POST /api/v1/reports
- GET /api/v1/reports/:reportId
- PATCH /api/v1/reports/:reportId
- PUT /api/v1/reports/:reportId/vote
- DELETE /api/v1/reports/:reportId/vote
- POST /api/v1/reports/:reportId/comments
- PATCH /api/v1/reports/:reportId/status
- GET /api/v1/reports/:reportId/history
- GET /api/v1/cities/:cityId/analytics
- GET /api/v1/cities/:cityId/news
- GET /api/v1/cities/:cityId/reports

Svaki endpoint mora imati:

- Validaciju ulaznih podataka.
- Authentication gdje je potrebna.
- Authorization gdje je potrebna.
- Odgovarajuće HTTP status kodove.
- Konzistentne response formate.
- Kontrolisane error responses.
- Dokumentaciju.
- Odgovarajuće testove.

Ne dozvoliti direktno izlaganje proizvoljnih database polja ili internih Prisma grešaka.

## 28. SECURITY REQUIREMENTS

Implementirati security-by-design pristup.

Zaštititi sistem od:

- Broken Access Control.
- IDOR.
- SQL Injection.
- Cross-Site Scripting.
- Cross-Site Request Forgery.
- Brute-force napada.
- Mass assignment.
- Malicious file uploads.
- Spam aktivnosti.
- Resource exhaustion.
- Session hijacking.
- Neovlaštenog pristupa podacima drugih gradova.

Implementirati:

- Argon2id password hashing.
- Secure cookie konfiguraciju.
- Rate limiting.
- Security headers.
- CORS konfiguraciju prema stvarnom deployment okruženju.
- Centralizovanu validaciju.
- Role i resource authorization.
- File size restrictions.
- Provjeru stvarnog formata fotografija.
- Sigurno generisanje naziva datoteka.
- Uklanjanje nepotrebnih EXIF metapodataka.
- Secret management.
- Audit logging.
- Sigurne produkcijske error responses.

Ne hardkodirati lozinke, tokene i API ključeve.

Ne logovati privatne podatke, lozinke ili autentifikacijske tokene.

Omogućiti prijavljivanje fotografija koje otkrivaju privatne podatke drugih osoba.

## 29. PERFORMANCE AND OPTIMIZATION

Aplikacija mora biti optimizovana za mobilne uređaje i sporije internet konekcije.

### Frontend optimization

Implementirati:

- Route-based code splitting.
- Lazy loading.
- Dynamic imports.
- Image compression.
- Responsive images.
- Lazy-loaded maps.
- Query caching.
- Request deduplication.
- Debounced search.
- Optimistic updates gdje su opravdani.
- Smanjivanje nepotrebnih React rendera.
- Kontrolisano učitavanje velikih lista.

### Backend optimization

Implementirati:

- Efikasne SQL upite.
- Select only required fields.
- Database indexes.
- Izbjegavanje N+1 query problema.
- Connection pooling.
- Ograničavanje količine vraćenih podataka.
- Caching često korištenih javnih podataka gdje je opravdan.
- Optimizovane agregacijske upite.
- Background processing kada postoji stvarna potreba.
- Timeouts za eksterne servise.

### Performance targets

Težiti sljedećim ciljevima na ključnim javnim stranicama:

- Lighthouse Performance: 90 ili više.
- Lighthouse Accessibility: 95 ili više.
- Lighthouse Best Practices: 90 ili više.
- LCP: 2.5 sekunde ili manje.
- CLS: 0.1 ili manje.
- INP: 200 milisekundi ili manje.

Ovo su ciljevi optimizacije, a ne unaprijed zagarantovani rezultati.

Izmjeriti performanse u stvarnom testnom okruženju i dokumentovati rezultate i ograničenja.

## 30. PROGRESSIVE WEB APPLICATION

Pripremiti aplikaciju kao Progressive Web App.

Implementirati:

- Web app manifest.
- App icons.
- Installable experience na podržanim uređajima.
- Service worker.
- Offline fallback.
- Cachiranje sigurnih statičkih resursa.
- Lokalno čuvanje nedovršene prijave.
- Indikator gubitka internet konekcije.

Offline prijava mora biti jasno označena kao neposlana dok backend ne potvrdi uspješno kreiranje.

Ne cachirati privatne autentifikovane API odgovore bez odgovarajuće sigurnosne strategije.

Push notifications i automatsku background synchronization tretirati kao dodatne funkcionalnosti zavisne od podrške uređaja i browsera.

## 31. ACCESSIBILITY AND LOCALIZATION

Težiti usklađenosti sa WCAG 2.2 AA zahtjevima.

Implementirati:

- Semantic HTML.
- Keyboard navigation.
- Visible focus states.
- Screen reader compatibility.
- ARIA attributes gdje su potrebni.
- Pristupačne forme.
- Dovoljan kontrast.
- Reduced motion.
- Alternative text.
- Tekstualne alternative informacijama prikazanim na mapama i grafikonima.

Status problema ne smije biti prepoznatljiv isključivo prema boji.

Primarni jezik aplikacije treba biti bosanski.

Pripremiti internacionalizacijsku arhitekturu za engleski i dodatne jezičke varijante u budućnosti.

Koristiti odgovarajuće lokalne formate datuma, vremena i geografskih naziva.

## 32. TESTING STRATEGY

Implementirati kombinaciju:

- Unit tests.
- Integration tests.
- End-to-end tests.
- Authorization tests.
- Database constraint tests.
- API validation tests.
- UI component tests.

Koristiti odgovarajuće alate poput Vitest, Supertest, React Testing Library i Playwright.

Obavezno testirati:

- Registraciju i prijavu.
- Neispravne kredencijale.
- Kreiranje prijave.
- Neispravne ulazne podatke.
- Učitavanje neispravnih fotografija.
- Duplo glasanje.
- Istovremene zahtjeve za glasanje.
- Promjenu glasa.
- Uklanjanje glasa.
- Nedozvoljene status transitions.
- Pristup administraciji bez odgovarajuće uloge.
- Pokušaj upravljanja prijavama drugog grada.
- Funkcionisanje analitičkih upita.
- Nedostupnost vanjskog news API-ja.
- Mobilni report creation flow.

Ne pisati testove koji samo formalno povećavaju coverage.

Testovi moraju provjeravati stvarne poslovne i sigurnosne zahtjeve.

## 33. OBSERVABILITY AND RELIABILITY

Implementirati:

- Structured application logs.
- Request identifiers.
- Centralized error handling.
- Health check endpoint.
- Database readiness check.
- Evidenciju grešaka eksternih servisa.
- Osnovno mjerenje API response vremena.
- Evidenciju neuspješnih background poslova, ako postoje.

Sistem mora nastaviti funkcionisati kada news servis ili druga neesencijalna integracija privremeno prestane raditi.

Korisniku prikazati razumljive poruke bez izlaganja internih tehničkih detalja.

Definisati osnovnu strategiju backupa baze i oporavka podataka.

## 34. DEMONSTRATION DATA

Pripremiti kvalitetan database seed za fakultetsku prezentaciju.

Kreirati:

- Najmanje 10 gradova.
- Različite korisničke uloge.
- Najmanje 100 raznovrsnih demonstracijskih prijava.
- Geografski smislene lokacije.
- Različite kategorije problema.
- Različite statuse.
- Glasove.
- Komentare.
- Historije statusa.
- Riješene probleme.
- Obavijesti.
- Demonstracijske inicijative, ako su implementirane.

Podaci trebaju biti dovoljno raznovrsni da demonstriraju funkcionalnost mape, filtera, analitike i administrativnog sistema.

Jasno označiti demonstracijske podatke kao simulirane.

Ne predstavljati izmišljene probleme, fotografije, vijesti ili aktivnosti gradskih službi kao stvarne događaje.

## 35. PROJECT DOCUMENTATION

Pripremiti profesionalnu dokumentaciju na engleskom jeziku koja sadrži:

- Project overview.
- Problem statement.
- Proposed solution.
- Target audience.
- Functional requirements.
- Non-functional requirements.
- System architecture diagram.
- Entity relationship diagram.
- Use case diagrams.
- Report lifecycle diagram.
- Authentication flow.
- API documentation.
- Database design decisions.
- Security considerations.
- Testing strategy.
- Performance results.
- Deployment instructions.
- Known limitations.
- Future improvements.

README mora sadržavati jasne instrukcije za pokretanje projekta, konfiguraciju environment variables, migracije, seedanje baze i pokretanje testova.

Pripremiti .env.example bez stvarnih tajni.

## 36. IMPLEMENTATION PRIORITIES

Ne pokušavati implementirati sve funkcionalnosti istovremeno.

### P0 — Mandatory MVP

- Authentication.
- User profiles.
- City management.
- Issue reporting.
- Image uploads.
- Interactive map.
- Community feed.
- Voting.
- Comments.
- Report lifecycle.
- Municipal report management.
- Responsive UI.
- Osnovna sigurnost.

### P1 — Portfolio and academic quality

- Advanced analytics.
- Notifications.
- Local news integration.
- Similar report detection.
- Moderation.
- Audit logs.
- PWA.
- Automated testing.
- CI/CD.
- Documentation.
- Before/after comparison.

### P2 — Optional innovations

- Citizen initiatives.
- Volunteer actions.
- City Health Index.
- Advanced geographic heatmaps.
- Email notifications.
- Web Push notifications.
- Multilingual support.
- Advanced transparency exports.

Sve P0 funkcionalnosti moraju biti stabilne prije proširivanja sistema.

Ne žrtvovati kvalitet osnovnog proizvoda radi većeg broja nedovršenih funkcionalnosti.

## 37. DEFINITION OF DONE

Funkcionalnost se smatra završenom tek kada:

- Frontend je implementiran.
- Backend je implementiran.
- Baza podataka je pravilno povezana.
- Validacija funkcioniše.
- Autorizacija funkcioniše.
- Error states su implementirani.
- Loading states su implementirani.
- Empty states su implementirani.
- Mobilni layout funkcioniše.
- Relevantni testovi prolaze.
- Ne postoje poznate kritične sigurnosne greške.
- Dokumentacija je ažurirana.

Ne koristiti nefunkcionalne dugmiće, lažne interakcije, hardkodirane statistike ili površne placeholder funkcionalnosti u finalnoj verziji.

Ako funkcionalnost nije implementirana, jasno je označiti ili ukloniti iz produkcijskog interfejsa.

## 38. FINAL PRESENTATION SCENARIO

Pripremiti demonstracijski scenario u kojem:

1. Građanin kreira korisnički nalog.
2. Odabire Sarajevo kao svoj grad.
3. Primjećuje pokvarenu javnu rasvjetu.
4. Fotografira problem.
5. Označava lokaciju na mapi.
6. Kreira prijavu.
7. Prijava postaje vidljiva na javnoj mapi.
8. Drugi građanin podržava prijavu i ostavlja komentar.
9. Gradski službenik otvara administrativni dashboard.
10. Pregledava i potvrđuje problem.
11. Dodjeljuje problem odgovornoj službi.
12. Mijenja status na IN_PROGRESS.
13. Građanin dobija obavijest.
14. Službenik dodaje fotografiju nakon popravke.
15. Problem prelazi u RESOLVED.
16. Analitika automatski prikazuje promjenu.
17. Građani mogu pregledati kompletan transparentan životni ciklus problema.

Cilj prezentacije je dokazati da aplikacija predstavlja kompletan funkcionalan poslovni sistem, a ne samo vizuelnu demonstraciju.

## 39. FINAL DEVELOPMENT INSTRUCTIONS

Prije implementacije:

1. Analizirati kompletne zahtjeve.
2. Identifikovati zavisnosti između modula.
3. Definisati MVP scope.
4. Projektovati arhitekturu.
5. Definisati database schema.
6. Definisati API contracts.
7. Definisati dizajnerski sistem.
8. Definisati navigacijsku strukturu.
9. Definisati sigurnosne zahtjeve.
10. Definisati acceptance criteria.

Nakon toga implementirati aplikaciju modularno, kroz funkcionalne cjeline koje se mogu nezavisno provjeriti.

Ne donositi značajne arhitektonske odluke bez tehničkog obrazloženja.

Prije korištenja eksternih biblioteka i API-ja provjeriti službenu dokumentaciju, kompatibilnost, dostupnost i uslove korištenja.

Ne generisati nepotrebno kompleksan kod.

Prioriteti projekta su:

1. Correctness.
2. User experience.
3. Security.
4. Reliability.
5. Maintainability.
6. Performance.
7. Accessibility.
8. Visual excellence.
9. Extensibility.

Konačni proizvod mora demonstrirati ozbiljno softversko inženjerstvo, izuzetno korisničko iskustvo i konkretnu društvenu vrijednost.

Build a product that people would genuinely want to use in their everyday lives, not merely a project designed to pass a university course.

---

## Addendum A — Institutional profiles (project owner, 2026-11-29)

Original request (verbatim):

> „i nek bude da civili mogu imati profil ali isto tako i opcina ili vlast ko je vec zaduzen za tu gradsku zajednicu"

English: citizens can have profiles, and so can the municipality or whichever authority is responsible for that city community.

How the design reads this (details in `docs/ARCHITECTURE.md` §4 and `docs/DATABASE_DESIGN.md`):

- **A1.** Responsible bodies (city administrations, municipalities, Brčko District government, cantonal bodies, public utility companies) get **public institution profiles**. A profile shows jurisdiction, contact channels, departments, official responses and announcements, and performance statistics computed from real data.
- **A2.** An institution profile is run by **individually authenticated staff accounts** linked through memberships. There are no shared logins, so every official action can be traced to a person in the audit log, while the public sees the institution's name.
- **A3.** Official actions (status changes, official responses, evidence photos) show the institution's identity and a recognisable "official" treatment.
- **A4.** Only a Super Admin can create or verify institutions and grant staff membership. Users can never give themselves institutional authority (spec §7).
- **A5.** In the demo, every institution profile is clearly labelled **"Simulacija"** unless real institutional cooperation exists (spec §3).
