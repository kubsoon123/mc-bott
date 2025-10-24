const mineflayer = require('mineflayer')
const fs = require('fs')
const path = require('path')

const ACCOUNTS_FILE = "C:\\Users\\jakub\\Downloads\\KASA\\zarejestrowane_konta\\accounts.json"

function loadAccountsFromFile() {
    try {
        const data = fs.readFileSync(ACCOUNTS_FILE, 'utf8')
        const accountsData = JSON.parse(data)
        
        if (Array.isArray(accountsData)) {
            console.log(`[INFO] Zaladowano ${accountsData.length} kont z pliku`)
            return accountsData
        } else if (typeof accountsData === 'object' && accountsData !== null) {
            const accounts = Object.keys(accountsData)
            console.log(`[INFO] Zaladowano ${accounts.length} kont z obiektu`)
            return accounts
        } else {
            throw new Error('Nieprawidlowy format pliku JSON')
        }
    } catch (error) {
        console.error('[ERROR] Blad podczas wczytywania kont:', error.message)
        return []
    }
}

const ACCOUNTS = loadAccountsFromFile()

const BASE_CONFIG = {
    host: 'anarchia.gg',
    port: 25565,
    version: '1.20.1'
}

// Globalne zmienne do śledzenia postępu
let completedBots = 0
let totalBots = ACCOUNTS.length
let restartScheduled = false
let failedBots = [] // Lista botów które się nie udały

function createBotController(username, index) {
    const BOT_CONFIG = { ...BASE_CONFIG, username }
    let bot
    let clickingRight = false
    let clickInterval = null
    let verificationTimeout = null
    let guiTimeout = null
    let guiHandled = false
    let moveInterval = null
    let lookInterval = null
    let jumpInterval = null
    let kitTimeout = null
    let kitSent = false
    let woodenPickaxeClicked = false
    let slot43Clicked = false
    let errorOccurred = false
    let botCompleted = false
    let retryCount = 0
    const MAX_RETRIES = 3

    const log = (msg) => console.log(`[${username}] ${msg}`)

    function stopAllActions() {
        if (clickingRight) {
            clearInterval(clickInterval)
            try { bot.deactivateItem() } catch (e) {}
            clickingRight = false
        }

        try { bot.clearControlStates() } catch (e) {}

        if (verificationTimeout) {
            clearTimeout(verificationTimeout)
            verificationTimeout = null
        }

        if (guiTimeout) {
            clearTimeout(guiTimeout)
            guiTimeout = null
        }

        if (moveInterval) {
            clearInterval(moveInterval)
            moveInterval = null
        }
        if (lookInterval) {
            clearInterval(lookInterval)
            lookInterval = null
        }
        if (jumpInterval) {
            clearInterval(jumpInterval)
            jumpInterval = null
        }
        if (kitTimeout) {
            clearTimeout(kitTimeout)
            kitTimeout = null
        }
    }

    function scheduleRetry() {
        if (retryCount < MAX_RETRIES) {
            retryCount++
            const delay = retryCount * 30000 // 30, 60, 90 sekund
            log(`[RETRY] Ponawiam probe za ${delay/1000} sekund (${retryCount}/${MAX_RETRIES})`)
            
            stopAllActions()
            if (bot) {
                try { bot.quit() } catch (e) {}
            }
            
            setTimeout(() => {
                log(`[RETRY] Uruchamiam ponownie...`)
                startBot()
            }, delay)
        } else {
            log(`[ERROR] Osiagnieto maksymalna liczbe prob (${MAX_RETRIES})`)
            failedBots.push(username)
            markBotCompleted()
        }
    }

    function markBotCompleted() {
        if (botCompleted) return
        botCompleted = true
        
        completedBots++
        log(`[STATUS] Zakonczono (${completedBots}/${totalBots})`)
        
        if (completedBots >= totalBots && !restartScheduled) {
            restartScheduled = true
            console.log(`\n[SYSTEM] Wszystkie boty zakonczyly prace`)
            console.log(`[SYSTEM] Udane: ${totalBots - failedBots.length}, Nieudane: ${failedBots.length}`)
            if (failedBots.length > 0) {
                console.log('[SYSTEM] Planowanie restartu nieudanych botow...')
                scheduleFailedBotsRestart()
            }
        }
    }

    function handleSlotError(error, slotNumber, action) {
        log(`[ERROR] Blad przy ${action} slotu ${slotNumber}: ${error.message}`)
        errorOccurred = true
        scheduleRetry()
    }

    function sendKitCommand() {
        log('[KIT] Wysylam komende /kit')
        
        if (typeof bot.chat === 'function') {
            try { 
                bot.chat('/kit')
                log('[OK] Komenda /kit wyslana')
                kitSent = true
                
                setTimeout(() => {
                    log('[TIME] 3 sekundy minely - klikam wooden_pickaxe (slot 20)')
                    if (bot.currentWindow) {
                        bot.clickWindow(20, 0, 0).then(() => {
                            log('[OK] Kliknieto wooden_pickaxe')
                            woodenPickaxeClicked = true
                        }).catch(err => {
                            handleSlotError(err, 20, 'klikaniu wooden_pickaxe')
                        })
                    } else {
                        log('[WARN] Brak otwartego okna - nie moge kliknac wooden_pickaxe')
                        scheduleRetry()
                    }
                }, 3000)
                
            } catch(e) {
                log(`[ERROR] Blad wysylania /kit: ${e.message}`)
                scheduleRetry()
            }
        } else {
            try {
                bot._client.write('chat_command', {
                    command: 'kit',
                    timestamp: BigInt(Date.now()),
                    salt: 0n,
                    argumentSignatures: [],
                    signedPreview: false,
                    previousMessages: [],
                    lastSeenMessages: { offset: 0, acknowledged: [] }
                })
                log('[OK] Komenda /kit wyslana (przez chat_command)')
                kitSent = true
                
                setTimeout(() => {
                    log('[TIME] 3 sekundy minely - klikam wooden_pickaxe (slot 20)')
                    if (bot.currentWindow) {
                        bot.clickWindow(20, 0, 0).then(() => {
                            log('[OK] Kliknieto wooden_pickaxe')
                            woodenPickaxeClicked = true
                        }).catch(err => {
                            handleSlotError(err, 20, 'klikaniu wooden_pickaxe')
                        })
                    } else {
                        log('[WARN] Brak otwartego okna - nie moge kliknac wooden_pickaxe')
                        scheduleRetry()
                    }
                }, 3000)
                
            } catch (err) {
                log(`[ERROR] Blad wysylania /kit: ${err.message}`)
                scheduleRetry()
            }
        }
    }

    function startBot() {
        // Reset stanu przy każdym restarcie
        clickingRight = false
        guiHandled = false
        kitSent = false
        woodenPickaxeClicked = false
        slot43Clicked = false
        errorOccurred = false

        bot = mineflayer.createBot(BOT_CONFIG)

        function sendChat(message) {
            if (!bot || !message) return
            if (typeof bot.chat === 'function') {
                try { bot.chat(message); return } catch(e){}
            }
            const command = message.startsWith('/') ? message.slice(1) : message
            try {
                bot._client.write('chat_command', {
                    command,
                    timestamp: BigInt(Date.now()),
                    salt: 0n,
                    argumentSignatures: [],
                    signedPreview: false,
                    previousMessages: [],
                    lastSeenMessages: { offset: 0, acknowledged: [] }
                })
            } catch (err) {}
        }

        bot.once('login', () => {
            log('[LOGIN] Zalogowano – wysylam /login za 3 s')
            setTimeout(() => {
                sendChat('/login Haslo123!')
                log('[CHAT] /login')
            }, 3000)

            setTimeout(() => {
                try { bot.setControlState('forward', true); log('[MOVE] Ruch do przodu') } catch(e){}
            }, 6000)

            lookInterval = setInterval(() => {
                try {
                    const yaw = ((Math.random()*360)-180) * Math.PI/180
                    const pitch = ((Math.random()*40)-20) * Math.PI/180
                    bot.look(yaw, pitch, true)
                } catch(e){}
            }, 3000 + Math.floor(Math.random()*2000))

            jumpInterval = setInterval(() => {
                try {
                    bot.setControlState('jump', true)
                    setTimeout(()=>{ try{bot.setControlState('jump', false)}catch(e){} }, 250 + Math.floor(Math.random()*250))
                } catch(e){}
            }, 8000 + Math.floor(Math.random()*7000))

            moveInterval = setInterval(() => {
                try {
                    const moves = ['left','right','forward','back', null, null]
                    const choice = moves[Math.floor(Math.random()*moves.length)]
                    if (choice) {
                        bot.setControlState(choice, true)
                        const duration = 400 + Math.floor(Math.random()*800)
                        setTimeout(()=>{ try{bot.setControlState(choice,false)}catch(e){} }, duration)
                    }
                } catch(e){}
            }, 4000 + Math.floor(Math.random()*3000))

            verificationTimeout = setTimeout(()=>{
                if(!clickingRight) log('[WARN] Brak weryfikacji – nie klikam')
            },5000)
        })

        bot.on('message', (message) => {
            const msg = message.toString()
            log(`[CHAT] ${msg}`)

            // Sprawdzanie różnych błędów
            if (msg.includes('Wchodzisz na serwer zbyt często') || 
                msg.includes('zbyt czesto') ||
                msg.includes('spróbować ponownie')) {
                log('[BLOCKADE] Blokada - zbyt czeste polaczenia')
                errorOccurred = true
                scheduleRetry()
                return
            }

            if (msg.includes('Hej! Wykryliśmy podejrzaną aktywność') || 
                msg.includes('Twój adres został chwilowo zablokowany') ||
                msg.includes('podejrzaną aktywność z twojego adresu IP')) {
                log('[BLOCKADE] WYKRYTO BLOKADE IP')
                errorOccurred = true
                scheduleRetry()
                return
            }

            if (msg.includes('Twoje konto zostało zweryfikowane!') && !clickingRight) {
                clearTimeout(verificationTimeout)
                verificationTimeout = null
                log('[OK] Zweryfikowano – start klikania prawym')

                clickingRight = true
                clickInterval = setInterval(() => {
                    try { bot.activateItem(); setTimeout(()=>{ try{bot.deactivateItem()}catch(e){} },100) } catch(e){}
                },1000)

                guiTimeout = setTimeout(()=>{
                    if(clickingRight){
                        log('[TIME] Nie otwarto GUI w 10 sek – zatrzymuje klikanie')
                        clearInterval(clickInterval)
                        clickingRight=false
                    }
                },10000)
            }

            if (msg.includes('Znajdujesz się w strefie ciszy')) {
                log('[SILENCE] Strefa ciszy – quit')
                stopAllActions()
                try{ bot.quit() } catch(e){}
            }
        })

        bot.on('windowOpen', async (window) => {
            if(!guiHandled) {
                guiHandled = true

                if(clickingRight){ 
                    clearInterval(clickInterval); 
                    clickingRight = false; 
                    log('[OK] GUI otwarte – zatrzymano klikanie') 
                }

                log('[GUI] GUI wyboru trybu – klikam slot 2 (BOXPVP)')
                stopAllActions()

                setTimeout(async ()=>{
                    try{
                        await bot.clickWindow(2,0,0)
                        log('[OK] Slot 2 OK - czekam 10 sekund i wysylam /kit')
                        
                        kitTimeout = setTimeout(() => {
                            log('[TIME] 10 sekund minelo - wysylam /kit')
                            sendKitCommand()
                        }, 10000)

                    } catch(err){ 
                        handleSlotError(err, 2, 'klikaniu')
                    }
                }, 2000)
            } 
            else if (woodenPickaxeClicked && !slot43Clicked) {
                log('[GUI] GUI po kliknieciu wooden_pickaxe - czekam 3 sekundy i klikam slot 43')
                setTimeout(() => {
                    log('[GUI] Klikam slot 43')
                    bot.clickWindow(43, 0, 0).then(() => {
                        log('[OK] Kliknieto slot 43')
                        slot43Clicked = true
                    }).catch(err => {
                        handleSlotError(err, 43, 'klikaniu')
                    })
                }, 3000)
            }
            else if (slot43Clicked) {
                log('[GUI] GUI po kliknieciu slotu 43 - czekam 3 sekundy i klikam slot 5 z SHIFTem')
                setTimeout(() => {
                    log('[GUI] Klikam slot 5 z SHIFTem')
                    bot.clickWindow(5, 0, 1).then(() => {
                        log('[OK] Przeniesiono kilof na pasek (SHIFT click)')
                        setTimeout(() => {
                            log('[TIME] 3 sekundy minely - wychodze z serwera')
                            bot.quit()
                            log('[EXIT] Wyszedlem z serwera')
                            markBotCompleted()
                        }, 3000)
                    }).catch(err => {
                        handleSlotError(err, 5, 'klikaniu SHIFT')
                    })
                }, 3000)
            }
        })

        bot.on('error',(err)=>{
            log(`[ERROR] Error: ${err.message}`)
            errorOccurred = true
            if (!botCompleted) {
                scheduleRetry()
            }
        })

        bot.on('kicked',(reason)=>{
            log(`[KICK] Kicked: ${reason}`)
            errorOccurred = true
            if (!botCompleted) {
                scheduleRetry()
            }
        })

        bot.on('end',()=>{
            log('[DISCONNECT] Rozlaczono')
            if (!errorOccurred && !botCompleted) {
                markBotCompleted()
            }
        })
    }

    startBot()
}

// Funkcja do restartowania nieudanych botów
function scheduleFailedBotsRestart() {
    console.log('[SYSTEM] Restartowanie nieudanych botow za 60 sekund...')
    
    setTimeout(() => {
        console.log(`[SYSTEM] Restartowanie ${failedBots.length} nieudanych botow...`)
        completedBots = 0
        restartScheduled = false
        const botsToRestart = [...failedBots]
        failedBots = []
        startAccountsSequentially(botsToRestart, 60000) // 60 sekund między botami przy restarcie
    }, 60000)
}

function startAccountsSequentially(accounts, delay=45000){
    let index=0
    function next(){
        if(index>=accounts.length) return
        const username=accounts[index]
        console.log(`\n[${username}] ▶ Start (${index+1}/${accounts.length})`)
        createBotController(username, index)
        index++
        setTimeout(next,delay)
    }
    next()
}

console.log(`[SYSTEM] Uruchamianie ${ACCOUNTS.length} botow co 45 sekund...`)
console.log('[SYSTEM] Lista kont:', ACCOUNTS)
startAccountsSequentially(ACCOUNTS, 45000)