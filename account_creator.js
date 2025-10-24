const mineflayer = require('mineflayer')
const fs = require('fs')
const path = require('path')

// ► Konfiguracja
const ACCOUNTS_FOLDER = path.join('C:', 'Users', 'jakub', 'Downloads', 'KASA', 'zarejestrowane_konta')
const ACCOUNTS_FILE = path.join(ACCOUNTS_FOLDER, 'accounts.json')

// UTWÓRZ FOLDER JEŚLI NIE ISTNIEJE
if (!fs.existsSync(ACCOUNTS_FOLDER)) {
    fs.mkdirSync(ACCOUNTS_FOLDER, { recursive: true })
    console.log(`[INFO] UTWORZONO FOLDER: ${ACCOUNTS_FOLDER}`)
} else {
    console.log(`[INFO] Folder już istnieje: ${ACCOUNTS_FOLDER}`)
}

// Lista lepszych nazw
const NAME_PREFIXES = [
  'Shadow', 'Dark', 'Light', 'Fire', 'Ice', 'Storm', 'Thunder', 'Night', 'Day',
  'Sky', 'Ocean', 'Mountain', 'Forest', 'River', 'Stone', 'Iron', 'Gold', 'Diamond',
  'Wolf', 'Fox', 'Eagle', 'Dragon', 'Phoenix', 'Tiger', 'Lion', 'Bear', 'Falcon',
  'Ghost', 'Spirit', 'Soul', 'Blade', 'Arrow', 'Bow', 'Sword', 'Shield', 'Armor',
  'Ancient', 'Mystic', 'Magic', 'Epic', 'Legend', 'Hero', 'King', 'Queen', 'Knight'
]

const NAME_SUFFIXES = [
  'Hunter', 'Walker', 'Rider', 'Slayer', 'Master', 'Lord', 'Killer', 'Seeker',
  'Breaker', 'Crusher', 'Destroyer', 'Warrior', 'Fighter', 'Guardian', 'Protector',
  'Warden', 'Watcher', 'Stalker', 'Runner', 'Jumper', 'Flyer', 'Swimmer', 'Diver',
  'Maker', 'Builder', 'Creator', 'Forger', 'Smith', 'Caster', 'Wizard', 'Mage',
  'Sorcerer', 'Warlock', 'Priest', 'Monk', 'Paladin', 'Rogue', 'Thief', 'Assassin'
]

let accountsCreated = 0
const TOTAL_ACCOUNTS = 49
const START_INTERVAL_MS = 60_000 // 1 minuta między uruchomieniami (zgodnie z prośbą)

const log = (msg) => console.log(`[SYSTEM] ${msg}`)

// Funkcja do generowania losowej nazwy
function generateUsername() {
  const prefix = NAME_PREFIXES[Math.floor(Math.random() * NAME_PREFIXES.length)]
  const suffix = NAME_SUFFIXES[Math.floor(Math.random() * NAME_SUFFIXES.length)]
  const number = Math.floor(Math.random() * 999) + 1
  return `${prefix}${suffix}${number}`
}

// Funkcja do zapisywania konta
function saveAccount(username) {
  try {
    console.log(`[SAVE] Probuje zapisac: ${username}`)

    // Wczytaj istniejące konta lub utwórz pustą tablicę
    let accounts = []
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const data = fs.readFileSync(ACCOUNTS_FILE, 'utf8')
      accounts = JSON.parse(data)
      console.log(`[FILE] Wczytano ${accounts.length} kont z pliku`)
    } else {
      console.log(`[FILE] Tworze nowy plik`)
    }

    // Dodaj nowe konto
    if (!accounts.includes(username)) {
      accounts.push(username)
      fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2))
      console.log(`[SAVE] ZAPISANO KONTO: ${username}`)
      console.log(`[STATS] Lacznie kont w pliku: ${accounts.length}`)
      return true
    } else {
      console.log(`[INFO] Konto juz istnieje w pliku: ${username}`)
      return false
    }

  } catch (error) {
    console.log(`[ERROR] BLAD ZAPISU: ${error.message}`)
    return false
  }
}

// helper sleep
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * attemptCreateForUsername(username, botNumber)
 * Uruchamia bota z danym username i czeka aż:
 *  - zostanie zarejestrowany (saveAccount wywołany) i
 *  - zaakceptowany zostanie regulamin (regulationAccepted === true)
 *
 * Zwraca Promise które resolve(true) gdy regulamin zaakceptowany (sukces),
 * lub resolve(false) gdy wystąpił błąd i trzeba powtórzyć całą próbę (np. brak rejestracji).
 *
 * Funkcja sama kończy bota (bot.quit()) po zakończeniu próby.
 */
function attemptCreateForUsername(username, botNumber) {
  return new Promise((resolve) => {
    const botLog = (msg) => console.log(`[${username}] ${msg}`)

    botLog(`[${botNumber}/${TOTAL_ACCOUNTS}] Uruchamiam bota: ${username}`)

    const bot = mineflayer.createBot({
      host: 'anarchia.gg',
      port: 25565,
      version: '1.20.1',
      username: username,
      // timeout options, jeśli potrzeba można dodać więcej ustawień
    })

    let registered = false
    let regulationAccepted = false
    let accountSaved = false
    let finished = false

    const finishWith = async (result) => {
      if (finished) return
      finished = true
      try {
        bot.quit()
      } catch (e) { /* ignore */ }
      // daj chwilę na clean quit
      await sleep(1000)
      resolve(result)
    }

    bot.on('windowOpen', async (window) => {
      // chcemy reagować wyłącznie jeśli użytkownik jest już zarejestrowany i regulamin jeszcze niezaakceptowany
      if (!registered || regulationAccepted) return

      botLog('[REGULAMIN] Otworzono GUI regulaminu')

      try {
        // klikamy slot 11 jak w oryginale
        await bot.clickWindow(11, 0, 0)
        botLog('[OK] Zaakceptowano regulamin (slot 11)')
        regulationAccepted = true

        // Zapisz konto jeśli jeszcze nie zapisane
        if (!accountSaved) {
          saveAccount(username)
          accountSaved = true
        }

        // mały delay zanim zakończymy
        setTimeout(() => {
          botLog('[EXIT] Rejestracja i regulamin zakonczone - wychodze')
          accountsCreated++
          log(`[STATS] Utworzono kont: ${accountsCreated}/${TOTAL_ACCOUNTS}`)
          finishWith(true) // sukces dla tej nazwy
        }, 1500)

      } catch (err) {
        botLog(`[ERROR] Blad akceptacji regulaminu: ${err.message}`)
        // nie kończymy od razu — pozwól aby 'end' event lub retry obsłużył ponowną próbę
      }
    })

    bot.on('message', (message) => {
      const msg = message.toString()

      // Rejestracja (przed regulaminem)
      if ((msg.includes('/register') || msg.includes('Zarejestruj')) && !registered) {
        botLog('[REG] Wykryto polecenie rejestracji')

        const captchaMatch = msg.match(/\d{6}/)
        if (captchaMatch) {
          const captchaCode = captchaMatch[0]
          botLog(`[CAPTCHA] Wykryto CAPTCHA: ${captchaCode}`)

          setTimeout(() => {
            bot.chat(`/register Haslo123! Haslo123! ${captchaCode}`)
            botLog(`[>] /register Haslo123! Haslo123! ${captchaCode}`)
            registered = true
            // zapis konta natychmiast po rejestracji (zabezpieczenie)
            if (!accountSaved) {
              saveAccount(username)
              accountSaved = true
            }
          }, 2000)
        } else {
          setTimeout(() => {
            bot.chat('/register Haslo123! Haslo123!')
            botLog('[>] /register Haslo123! Haslo123!')
            registered = true
            if (!accountSaved) {
              saveAccount(username)
              accountSaved = true
            }
          }, 2000)
        }
      }

      // Po udanej rejestracji (różne serwery używają różnych tekstów)
      if ((msg.includes('pomyslnie') || msg.includes('success') || msg.includes('zarejestrowany') || msg.includes('registered')) && !regulationAccepted) {
        botLog('[OK] Rejestracja udana! Czekam na GUI regulaminu...')
        registered = true
        if (!accountSaved) {
          saveAccount(username)
          accountSaved = true
        }
        // Nie kończymy tutaj — czekamy na windowOpen który zaakceptuje regulamin.
      }

      // Błędy rejestracji -> trzeba zmienić nazwę / spróbować ponownie
      if (msg.includes('blad') || msg.includes('error') || msg.includes('juz istnieje') || msg.includes('already')) {
        botLog('[ERROR] Blad rejestracji lub komunikat serwera - zakończenie tej próby, powtórka z tą samą nazwą')
        // zakończ i zwróć false => zewnętrzny loop spróbuje ponownie tę samą nazwę
        setTimeout(() => finishWith(false), 1000)
      }
    })

    bot.on('kicked', (reason) => {
      botLog(`[KICK] Kicked: ${reason}`)
      // jeśli bot został kicknięty przed zaakceptowaniem regulaminu, spróbujemy ponownie tą samą nazwą
      setTimeout(() => finishWith(false), 1000)
    })

    bot.on('error', (err) => {
      botLog(`[ERROR] Error: ${err.message}`)
      // zakończ próbę z błędem -> zewnętrzny kod ponowi
      setTimeout(() => finishWith(false), 1000)
    })

    bot.on('end', () => {
      botLog('[INFO] Rozlaczono')
      // jeśli rozłączenie nastąpiło, ale regulamin już zaakceptowany, finishWith(true) został już wywołany.
      // Jeśli nie, to sygnalizujemy, że trzeba powtórzyć próbę.
      if (!finished) {
        setTimeout(() => finishWith(false), 500)
      }
    })

    // Safety timeout (np. serwer nic nie robi) - zakończ próbę jako nieudana po ~2 min
    const SAFE_TIMEOUT = setTimeout(() => {
      botLog('[TIMEOUT] Przekroczono czas oczekiwania dla tej próby, restartuje probe tej samej nazwy')
      if (!finished) finishWith(false)
    }, 120000)

    // Po resolve usuń timeout
    const origResolve = resolve
    resolve = (r) => {
      clearTimeout(SAFE_TIMEOUT)
      origResolve(r)
    }
  })
}

/**
 * startSequentialCreation()
 * Główna pętla uruchamiająca kolejne konta sekwencyjnie.
 * Dla każdej z 49 pozycji:
 *  - wygeneruj nazwę
 *  - powtarzaj attemptCreateForUsername(...) aż zwróci true (regulamin zaakceptowany)
 *  - po sukcesie poczekaj START_INTERVAL_MS i przejdź do następnej
 */
async function startSequentialCreation() {
  log(`[START] Rozpoczynam tworzenie ${TOTAL_ACCOUNTS} kont (sekwencyjnie). Interwal: ${START_INTERVAL_MS} ms`)
  log(`[FILE] Plik z kontami: ${ACCOUNTS_FILE}`)

  for (let i = 1; i <= TOTAL_ACCOUNTS; i++) {
    let username = generateUsername()
    let attemptOK = false
    let attempts = 0

    // dopóki ta nazwa nie przejdzie całego procesu (rejestracja + regulamin), powtarzaj
    while (!attemptOK) {
      attempts++
      console.log(`\n[LOOP] Tworzenie konta ${i}/${TOTAL_ACCOUNTS} - proba #${attempts} dla nazwy: ${username}`)
      try {
        const result = await attemptCreateForUsername(username, i)
        if (result === true) {
          attemptOK = true
          console.log(`[DONE] Konto ${username} przeszlo pelny proces.`)
        } else {
          // jeśli próba nie powiodła się, zostawiamy tę samą nazwę i próbujemy ponownie
          console.log(`[RETRY] Próba dla ${username} nie powiodła się - próbuję ponownie tą samą nazwą.`)
          await sleep(5000) // krótka przerwa przed ponowną próbą
        }
      } catch (err) {
        console.log(`[EX] Nieoczekiwany błąd podczas próby: ${err?.message || err}`)
        await sleep(5000)
      }
    }

    // Po sukcesie, jeśli jeszcze nie osiągnięto limitu, odczekaj interwał przed kolejnym uruchomieniem
    if (i < TOTAL_ACCOUNTS) {
      console.log(`[WAIT] Czekam ${START_INTERVAL_MS} ms przed tworzeniem kolejnego konta...`)
      await sleep(START_INTERVAL_MS)
    } else {
      console.log(`[COMPLETE] Osiagnieto cel: ${TOTAL_ACCOUNTS} kont.`)
    }
  }
}

// Start
startSequentialCreation().catch(err => {
  console.error('[FATAL] Nieoczekiwany błąd w głównej pętli:', err)
})
