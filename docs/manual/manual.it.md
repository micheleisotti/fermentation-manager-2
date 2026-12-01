# Fermentation Manager 2 – Manuale

Versione 2.3.2 · Michele Isotti

## 1. Cos'è Fermentation Manager 2

Fermentation Manager 2 (FM2) monitora, registra e analizza fermentazioni su bioreattori con controller connessi in locale (nella versione 2.3.2 solo controller Applikon ez2-Control). Il controller regola; FM2 legge, registra, avvisa e invia solo comandi autorizzati.

**Struttura**

- **Servizio Windows (`fm2`)** sul PC collegato ai bioreattori: parla con i controller, esegue logiche, allarmi e analisi.
- **Database** (SQLite) sullo stesso PC: tutti i dati restano lì.
- **Interfaccia** web: si apre dal browser del PC (`http://localhost:8000`) o da remoto tramite VPN (Tailscale). Ogni dispositivo mostra solo l'interfaccia: calcoli e comandi avvengono sempre sul PC.

**Il controller fisico ha sempre la priorità.** Ogni valore scritto da FM2 si può cambiare dal display. Se sul display o sull'interfaccia web del controller qualcuno è collegato con login, FM2 non può scrivere finché non esce. FM2 legge sempre; scrive solo i comandi previsti (setpoint, limiti, loop, profili, assegnazione attuatori, pompe manuali) e rilegge ogni valore per verifica.

**Livelli utente**

| Livello | Cosa può fare |
| --- | --- |
| Administrator | Tutto, gestione utenti, bioreattori, notifiche, accesso remoto e assegnazione degli attuatori |
| Operator | Pianificare ed eseguire esperimenti, comandi al controller, analisi; non le impostazioni di sistema |
| Observer/Guest | Solo visualizzazione: monitoraggio, esperimenti, analisi; nessun comando |

Il primo Administrator si crea solo dal PC del laboratorio.

## 2. Configurazione e primi passi

1. Sul PC del laboratorio apri FM2 ed entra come **Guest**.
2. **Settings › Users**: crea il tuo utente con un PIN (4–8 cifre). Il primo utente creato dal PC può diventare Administrator.
3. **Settings › Bioreactors & probes**: aggiungi ogni bioreattore con nome (es. R1-sx), indirizzo IP del controller, driver (nella versione 2.3.2 è disponibile solo **ez2-Control**) e intervallo di campionamento. Usa **Test connection** per verificare. È disponibile anche un driver simulatore, che crea un bioreattore virtuale con dati fittizi per provare il software senza esperimenti reali in corso.

La schermata Home permette di visualizzare in tempo reale i bioreattori configurati, con i dati live, in idle o con esperimento in corso.\
In basso sono accessibili gli ultimi esperimenti.

**Barra laterale** (in basso su mobile): sono accessibili le sezioni Home, Experiments, Analysis, Library, Settings; lo stato dei bioreattori (un clic apre la pagina del controller); le notifiche; l'utente collegato, da cui si cambia utente.

**Simulator**: un driver che imita un controller. Aggiungi un bioreattore con driver Simulator per esplorare tutte le funzioni senza un esperimento o un bioreattore reale.

## 3. Termini importanti

| Termine | Significato |
| --- | --- |
| Probe (sonda) | Sensore che misura un valore: pH, temperatura, dO2, livello |
| Actuator (attuatore) | Uscita del controller: pompa, valvola, agitatore |
| Channel (canale) | Prende il nome dalla sonda e comprende sonda e attuatori assegnati (es. pH → Alkali e Addition 2) |
| Loop | Il controllo automatico di un canale, eseguito dal controller in base a un algoritmo (es: PID): confronta valore e setpoint e muove gli attuatori |
| Setpoint | Valore obiettivo del canale |
| Process limits | Limiti di processo e allarme: fuori da questi FM2 avvisa |
| Profile (profilo) | Insieme salvato di setpoint, limiti, modalità di controllo e parametri PID, da caricare sul controller |
| Rule | Azione eseguita da FM2 (non dal controller) durante la fermentazione: impulso di una pompa libera o cambio di setpoint; si ferma se il PC non è collegato |
| Experiment | Una corsa su un bioreattore, con dati, eventi, campionamenti e note |
| Event | Ogni azione o cambiamento registrato (comandi, allarmi, reset), con autore e ora |

## 4. Controller

La pagina del controller si apre sempre dallo stato del bioreattore nella barra laterale (o dalla sua card in Home, se non c'è un esperimento). Mostra:

- **valori live** di tutti i canali e trend delle ultime 3 ore (non salvati);
- **Channels**: per ogni canale la sonda, gli attuatori assegnati e lo stato del loop; sotto, gli attuatori liberi e quelli non installati;
- **Edit** su un valore: setpoint e process limits;
- **Loops**: accensione e spegnimento dei loop; **Reset counters**: azzera i contatori di dosaggio, uno per uno;
- **Manual pumps**: prime e attivazione manuale tenendo premuto (vedi 5.2).

**Loop e PID.** Il loop è eseguito dal controller: confronta il valore della sonda con il setpoint e muove gli attuatori. L'algoritmo (PID, Adaptive…) e i suoi parametri stanno nel profilo. FM2 non regola: imposta i parametri e descrive come il controller ha regolato.

**Edit actuators** assegna o libera un attuatore in un canale (es. togliere Addition 2 dal pH per usarlo in una rule). Lo può fare solo un **Administrator**, con il loop spento e nessuna fermentazione in corso. Le valvole dei gas (N2, aria) compaiono ma **la gestione dei gas non è ancora supportata**.

**Profili.** Un profilo salva setpoint, process limits, modalità di controllo e parametri del loop (pH, temperatura) e i valori di dO2 e agitazione. Si sceglie in planning e si carica sul controller con **Check and load**: FM2 scrive i valori, li rilegge e segnala le differenze con quanto c'è sul controller.

**NB: calibrazioni, interlock e regolazioni degli attuatori restano sul display del controller fisico.**

## 5. Experiments

Un esperimento passa per cinque fasi: **Planned → Preparing → Fermenting → Completed → analizzato**. Si crea con **New** e si segue dalla stessa pagina, con le schede Planning, Fermentation e Analysis in alto.

### 5.1 Planning

- **General**: nome, ceppo, bioreattore, note. Il nome dell'esperimento è un campo obbligatorio.
- **Medium and buffer**: terreno e buffer dalla Library, volume di lavoro e di buffer disponibile.
- **Control**: i canali da attivare (solo quelli appariranno durante la corsa) e il profilo. Il profilo si sceglie prima di creare; i valori si possono ritoccare e salvare come nuovo profilo.
- **Rules**: azioni che FM2 esegue da solo durante la fermentazione (vedi 5.5).
- **Parallel run**: crea o collega l'esperimento partner sull'altro bioreattore, per corse condotte insieme.

Ordine: compila → **Create plan** → **Check and load to controller** (scrive il profilo e lo rilegge; si può fare anche dopo, in preparazione) → **Go to fermentation**.

Un piano si può salvare come template per riusarlo.

### 5.2 Preparing

La pagina live è aperta, il monitoraggio e gli avvisi sono attivi, ma la corsa non è ancora registrata.

Dalla pagina si possono caricare il profilo, accendere i loop, azzerare i contatori, usare le pompe manuali (prime per riempire i tubi, attivazione tenendo premuto) e guardare i trend delle ultime 3 ore. **Start experiment** dopo l'inoculo fissa t = 0.

Pompe manuali: si fermano appena si rilascia il pulsante, se la connessione cade e comunque dopo 60 s.

Il prime viene conteggiato nel totale del contatore, per questo conviene azzerare i contatori prima dell'inoculo.

### 5.3 Fermenting

FM2 registra ogni lettura all'intervallo impostato (default 5 s) insieme allo stato di ciascun loop. Schede:

- **Trends**: grafico dei canali con setpoint, limiti ed eventi; l'esperimento partner si sovrappone opzionalmente;
- **Buffering**: volume cumulativo e velocità di dosaggio di base e acido;
- **Gas**: predisposta, la gestione dei gas non è ancora supportata;
- **Sampling**: inserimento dei campionamenti e delle variabili manuali (OD, HPLC…), anche dopo la fine della corsa.

**Fasi rilevate**: FM2 riconosce l'inizio dell'acidificazione (pH sceso di 0,25 dal valore iniziale), la fase esponenziale e la sua fine (dalla velocità di dosaggio della base) e la fine probabile della fermentazione. Compaiono come eventi "Detected" sui grafici, come notifica e come valori nell'analisi; le soglie sono in Settings › Notifications.

Toccando un valore si modificano setpoint e limiti; dal pannello si gestiscono loop, contatori e pompe manuali. **End experiment** chiude la registrazione. Ogni comando finisce negli eventi con autore e ora.

### 5.4 Analisi dell'esperimento

Presenta i dati e i grafici del singolo esperimento: andamento dei canali, dosaggio del buffer, variabili manuali con i modelli di crescita, fine stimata. Per ogni loop mostra quanto il valore è rimasto vicino al setpoint (media, scostamento, tempo in tolleranza) e suggerimenti sui parametri PID. Si esportano i dati in XLSX o CSV e le figure in PNG, SVG o PDF.

### 5.5 Rules

Una rule è un'azione che FM2 esegue da solo mentre l'esperimento è in fermentazione. Si imposta in planning: **quando** (a un evento rilevato, a un'ora dall'inizio, quando una sonda supera un valore) e **cosa** (cambio di setpoint, oppure impulso di una pompa non usata da un loop).

- Esempio: a "Fermentation probably finished", setpoint di temperatura → 4 °C.
- Un cambio di setpoint è applicato solo se rientra nei process limits presenti in quel momento sul controller; altrimenti FM2 invia una notifica e non lo cambia.
- Un impulso dura al massimo 30 s e la rule si ferma al volume massimo impostato; il volume è letto dal contatore della pompa.

**Attenzione**: il controller non spegne da solo una pompa avviata da FM2. Se il PC del laboratorio si blocca o perde la rete dei bioreattori durante un impulso, la pompa continua finché non la si ferma dal display. Se non riesce a spegnerla, FM2 invia un allarme.

## 6. Analysis

Una **analysis session** mette insieme più esperimenti conclusi.\
Si selezionano gli esperimenti e si assegna a ciascuno una condizione (es. wild type, mutante; repliche della stessa condizione).

- curve medie ± deviazione standard per condizione, sui tempi comuni alle repliche;
- fitting dei modelli di crescita (Gompertz modificato, logistico, Baranyi-Roberts) e parametri cinetici;
- confronto dei parametri: t-test di Welch per 2 condizioni, ANOVA a una via con Tukey HSD per 3 o più;
- export dei dati in XLSX e delle figure.

Con meno di 2 repliche per condizione non si calcolano deviazioni né test. Il codice delle analisi è pubblico e citabile (Settings › How to cite).

## 7. Library

Elementi riutilizzabili, creati qui o direttamente durante il planning:

- **Media**: terreni di coltura;
- **Buffers / base**: buffer di dosaggio, con molarità (per avere le quantità anche in moli);
- **Controller profiles**: profili di controllo (sezione 4);
- **Manual variables**: variabili misurate a mano (OD, HPLC…) con unità e categoria (biomassa, substrato, prodotto, altro), che decide come entrano nei calcoli;
- **Templates**: piani di esperimento salvati, per ripartire da una configurazione nota.

Gli elementi usati da un esperimento non si eliminano: si archiviano.

## 8. Accesso remoto e notifiche

L'interfaccia si usa anche da telefono o da un altro computer, tramite la VPN Tailscale:

1. installa Tailscale e crea un account;
2. chiedi a chi gestisce la rete Tailscale del laboratorio di condividerti il PC;
3. apri FM2 dal QR code o dall'indirizzo in **Settings › Remote access**; dal browser si può installare come app.

Alcune impostazioni (accesso remoto, backup, loop control) si modificano solo dal PC del laboratorio; i comandi da remoto sono permessi solo se abilitati lì. Ogni modifica, locale o remota, è registrata negli eventi con autore e ora.

**Notifiche** (Settings › Notifications): allarmi, valori fuori limite, controller che non risponde, fasi rilevate, fermentazione probabilmente finita, rule. Si ricevono come notifiche dell'app (push, da attivare su ogni dispositivo) e/o tramite Telegram o ntfy.

**Se manca la connessione**: "Controller not responding" significa che il PC del laboratorio è acceso ma non raggiunge il bioreattore (switch, cavo o controller spento). Se invece è il dispositivo remoto a non raggiungere il PC, il problema può essere la sua connessione o il PC stesso: da remoto le due cose non si distinguono. I controller continuano comunque a regolare da soli.
