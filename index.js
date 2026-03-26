import { dates } from '/utils/dates'
import Groq from "groq-sdk";

const polygonKey = import.meta.env.VITE_POLYGON_API_KEY
const groqKey = import.meta.env.VITE_GROQ_API_KEY

// ─── Model fallback chain (free tier strategy) ────────────────────────────────
// llama-3.3-70b-versatile → best quality, 1,000 req/day
// llama3-8b-8192          → fallback, 14,400 req/day

const tickersArr = []

const generateReportBtn = document.querySelector('.generate-report-btn')
generateReportBtn.addEventListener('click', fetchStockData)

document.getElementById('ticker-input-form').addEventListener('submit', (e) => {
    e.preventDefault()
    const tickerInput = document.getElementById('ticker-input')
    if (tickerInput.value.length > 2) {
        generateReportBtn.disabled = false
        const newTickerStr = tickerInput.value
        tickersArr.push(newTickerStr.toUpperCase())
        tickerInput.value = ''
        renderTickers()
    } else {
        const label = document.getElementsByTagName('label')[0]
        label.style.color = 'red'
        label.textContent = 'You must add at least one ticker. A ticker is a 3-letter or more code for a stock. E.g TSLA for Tesla.'
    }
})

function renderTickers() {
    const tickersDiv = document.querySelector('.ticker-choice-display')
    tickersDiv.innerHTML = ''
    tickersArr.forEach((ticker) => {
        const newTickerSpan = document.createElement('span')
        newTickerSpan.textContent = ticker
        newTickerSpan.classList.add('ticker')
        tickersDiv.appendChild(newTickerSpan)
    })
}

// ─── Markdown → HTML converter ────────────────────────────────────────────────
// Cleans up any stray markdown the AI might still produce
function markdownToHtml(text) {
    let html = text
        // Bold: **text** or __text__
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/__(.*?)__/g, '<strong>$1</strong>')
        // Italic: *text* or _text_
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/_(.*?)_/g, '<em>$1</em>')
        // Headings: ## Heading → <h3>
        .replace(/^###\s(.+)/gm, '<h4>$1</h4>')
        .replace(/^##\s(.+)/gm, '<h3>$1</h3>')
        .replace(/^#\s(.+)/gm, '<h2>$1</h2>')
        // Bullet points: - item or * item
        .replace(/^[\-\*]\s(.+)/gm, '<li>$1</li>')
        // Wrap consecutive <li> into <ul>
        .replace(/(<li>[\s\S]*?<\/li>)(\n<li>[\s\S]*?<\/li>)*/g, '<ul>$&</ul>')
        // Horizontal rule
        .replace(/^---$/gm, '<hr>')
        // Double newline → paragraph break
        .replace(/\n{2,}/g, '</p><p>')
        // Single newline → <br>
        .replace(/\n/g, '<br>')

    // Wrap in paragraph tags if not already wrapped in a block element
    if (!html.startsWith('<h') && !html.startsWith('<ul') && !html.startsWith('<p')) {
        html = `<p>${html}</p>`
    }

    return html
}

const loadingArea = document.querySelector('.loading-panel')
const apiMessage = document.getElementById('api-message')

// ─── Step 1: Fetch stock price data from Polygon ──────────────────────────────
async function fetchStockData() {
    document.querySelector('.action-panel').style.display = 'none'
    loadingArea.style.display = 'flex'
    try {
        const stockData = await Promise.all(tickersArr.map(async (ticker) => {
            const url = `https://polygon-worker-api.oussamagrimida1970.workers.dev/?ticker=${ticker}&startDate=${dates.startDate}&endDate=${dates.endDate}`
            const response = await fetch(url)
            
            if (!response.ok) {
                const errMsg = await response.text()
                throw new Error(`Worker Error: ${errMsg}`)
            }

            apiMessage.innerText = 'Creating report...'
        
            return response.text()
        }))
        fetchReport(stockData.join(''))
    } catch (err) {
        loadingArea.innerText = `There was an error fetching stock data: ${err.message}`
        console.error('Polygon fetch error:', err)
    }
}

// ─── Step 2: Send data to Groq and get the AI report ─────────────────────────
async function fetchReport(data) {
    const messages = [
        {
            role: 'system',
            content: `You are a trading guru called Dodgy Dave. Given data on share prices over the past 3 days, write a report of no more than 150 words describing the stock performance and recommending whether to buy, hold or sell.

IMPORTANT FORMATTING RULES:
- Write in plain, conversational prose only.
- Do NOT use markdown symbols like **, *, ##, or ---.
- Do NOT use bullet points or numbered lists.
- Use short punchy sentences. Be colorful and entertaining but professional.
- End with a clear one-line recommendation per stock.

Use the style examples between ### as a guide for tone and energy.`
        },
        {
            role: 'user',
            content: `${data}
            ###
            OK baby, hold on tight! You are going to haate this! Over the past three days, Tesla (TSLA) shares have plummeted. The stock opened at $223.98 and closed at $202.11 on the third day, with some jumping around in the meantime. This is a great time to buy, baby! But not a great time to sell! But I'm not done! Apple (AAPL) stocks have gone stratospheric! This is a seriously hot stock right now. They opened at $166.38 and closed at $182.89 on day three. So all in all, I would hold on to Tesla shares tight if you already have them - they might bounce right back up and head to the stars! They are volatile stock, so expect the unexpected. For AAPL stock, how much do you need the money? Sell now and take the profits or hang on and wait for more! If it were me, I would hang on because this stock is on fire right now!!! Apple are throwing a Wall Street party and y'all invited!
            ###
            ###
            Apple (AAPL) is the supernova in the stock sky. It shot up from $150.22 to a jaw-dropping $175.36 by the close of day three. We are talking about a stock that is hotter than a pepper sprout in a chilli cook-off, and it is showing no signs of cooling down! If you are sitting on AAPL stock, you might as well be sitting on the throne of Midas. Hold on to it, ride that rocket, and watch the fireworks, because this baby is just getting warmed up! Then there is Meta (META), the heartthrob with a penchant for drama. It winked at us with an opening of $142.50, but by the end of the thrill ride, it was at $135.90, leaving us a little lovesick. META is not for the weak-kneed. Stay on that AAPL gravy train. As for META, keep your spurs on and be ready for the rally.
            ###
            `
        }
    ]
    try {
       const url = 'https://groq-api-worker.oussamagrimida1970.workers.dev/'

       const response = await fetch(url, {
            method: 'POST',
            headers:{'Content-Type': 'application/json'},
            body: JSON.stringify(messages)
       })
       const data = await response.json()

       if (!response.ok){
        throw new Error(`Worker Error: ${data.error}`);
       }
       
       renderReport(data.content)

    } catch (err) {
        // Any other error — stop and show message
        console.error(err.message)
        loadingArea.innerText = 'Unable to access AI. Please refresh and try again.'
    }
    
}

// ─── Step 3: Render the report cleanly ───────────────────────────────────────
function renderReport(output) {
    loadingArea.style.display = 'none'
    const outputArea = document.querySelector('.output-panel')
    const report = document.createElement('div')
    report.classList.add('report-content')
    report.innerHTML = markdownToHtml(output)
    outputArea.appendChild(report)
    outputArea.style.display = 'flex'
}