import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
    getFirestore, 
    collection, 
    addDoc, 
    getDocs, 
    query, 
    where, 
    deleteDoc, 
    doc, 
    updateDoc,
    orderBy 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// === CONFIGURACIÓN DE FIREBASE (PEGA AQUÍ TU CONFIGURACIÓN DE LA CONSOLA) ===
const firebaseConfig = {
  apiKey: "AIzaSyBdqa_Qdfe3mxsBEccjAaOc-YDmHkE--tI",
  authDomain: "gymhub-b1d19.firebaseapp.com",
  projectId: "gymhub-b1d19",
  storageBucket: "gymhub-b1d19.firebasestorage.app",
  messagingSenderId: "813003490724",
  appId: "1:813003490724:web:b21bdc6937063e1f2e2d31"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let currentUser = null;
let allExercises = []; 
window.gymCharts = {}; // Para almacenar y destruir gráficas viejas

window.selectProfile = function(name) {
    currentUser = name;
    localStorage.setItem('gymhub_profile', name);
    document.getElementById('current-user').innerText = name;
    document.getElementById('profile-modal').classList.remove('active');
    loadData();
};

window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('gymhub_profile');
    if (saved) selectProfile(saved);
    const today = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    document.getElementById('current-date').innerText = today.charAt(0).toUpperCase() + today.slice(1);
});

// === CARGA GLOBAL ===
async function loadData() {
    if (!currentUser) return;
    document.getElementById('sync-status').innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sincronizando...';

    try {
        const q = query(collection(db, "entrenamientos"), where("perfil", "==", currentUser), orderBy("fecha", "desc"));
        const snapshot = await getDocs(q);
        allExercises = [];
        snapshot.forEach(d => allExercises.push({ id: d.id, ...d.data() }));
        
        renderToday();
        renderHistory();
        renderProgressCharts();
        document.getElementById('sync-status').innerHTML = '<i class="fas fa-cloud"></i> Sincronizado';
    } catch (e) {
        console.error(e);
        document.getElementById('sync-status').innerHTML = '<span style="color:red">Error. Revisa Firebase.</span>';
    }
}

// === LÓGICA DE DUPLICADOS (CONECTAR PROGRESO) ===
function getStandardName(name) {
    // Busca si ya hay un ejercicio con ese nombre exacto (ignorando mayus/minus)
    const normalized = name.trim().toLowerCase();
    const existing = allExercises.find(ex => ex.ejercicio.trim().toLowerCase() === normalized);
    
    if (existing) {
        alert("¡Ya está este ejercicio en tu historial! Se ha conectado automáticamente para mostrar tu progreso.");
        return existing.ejercicio; // Devuelve el nombre con la capitalización original para agruparlo perfecto
    }
    return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(); // Si es nuevo, lo capitaliza normal
}

// === RENDERIZAR HOY ===
function renderToday() {
    const container = document.getElementById('exercise-list');
    container.innerHTML = '';
    const todayStr = new Date().toLocaleDateString('es-ES');
    
    const todaysDocs = allExercises.filter(ex => new Date(ex.fecha).toLocaleDateString('es-ES') === todayStr);

    if(todaysDocs.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:var(--text-muted); margin-top:20px;">No has entrenado hoy.</p>';
        return;
    }

    todaysDocs.forEach((ex) => {
        const card = document.createElement('div');
        card.className = 'exercise-card';
        card.innerHTML = `
            <div class="exercise-header">
                <div class="ex-title-group">
                    <h3>${ex.ejercicio}</h3>
                    <button class="btn-icon action-edit" onclick="editExercise('${ex.id}', '${ex.ejercicio}')"><i class="fas fa-pen"></i></button>
                </div>
                <button class="btn-icon action-delete" onclick="deleteExercise('${ex.id}')"><i class="fas fa-trash"></i></button>
            </div>
            <div id="sets-container-${ex.id}">
                ${renderSetsHTML(ex.id, ex.series || [])}
            </div>
            <button class="btn-add-set" onclick="addSet('${ex.id}')"><i class="fas fa-plus"></i> Añadir Serie</button>
        `;
        container.appendChild(card);
    });
}

function renderSetsHTML(docId, series) {
    if (series.length === 0) return '';
    return series.map((set, index) => `
        <div class="set-row">
            <div class="set-num">${index + 1}</div>
            <input type="number" class="glass-input" placeholder="Kg" value="${set.peso || ''}" onchange="updateSet('${docId}', ${index}, 'peso', this.value)">
            <div class="reps-wrapper">
                <input type="number" class="glass-input" placeholder="Reps" value="${set.reps || ''}" 
                    oninput="toggleAsistInput(this)" onchange="updateSet('${docId}', ${index}, 'reps', this.value)">
                <input type="number" class="glass-input mini-input ${set.reps ? '' : 'hidden'}" placeholder="Ayuda" value="${set.asistidas || ''}" 
                    onchange="updateSet('${docId}', ${index}, 'asistidas', this.value)">
            </div>
            <button class="btn-dropset ${set.dropset ? 'active' : ''}" onclick="toggleDropset('${docId}', ${index}, this)">Drop</button>
        </div>
    `).join('');
}

// === ACCIONES MANUALES ===
window.toggleAsistInput = function(inputElement) {
    const miniInput = inputElement.nextElementSibling;
    if (inputElement.value > 0) miniInput.classList.remove('hidden');
    else miniInput.classList.add('hidden');
};

window.addSet = async function(docId) {
    const docData = allExercises.find(e => e.id === docId);
    if(!docData.series) docData.series = [];
    docData.series.push({ peso: '', reps: '', asistidas: '', dropset: false });
    await updateDoc(doc(db, "entrenamientos", docId), { series: docData.series });
    renderToday();
};

window.updateSet = async function(docId, setIndex, field, value) {
    const docData = allExercises.find(e => e.id === docId);
    docData.series[setIndex][field] = value;
    await updateDoc(doc(db, "entrenamientos", docId), { series: docData.series });
    
    // Actualizamos las gráficas en segundo plano si cambió el peso
    if(field === 'peso') renderProgressCharts(); 
};

window.toggleDropset = async function(docId, setIndex, btnElement) {
    const docData = allExercises.find(e => e.id === docId);
    docData.series[setIndex].dropset = !docData.series[setIndex].dropset;
    await updateDoc(doc(db, "entrenamientos", docId), { series: docData.series });
    btnElement.classList.toggle('active');
};

window.addNewExercisePrompt = async function(voiceName = null, voiceWeight = '', voiceReps = '') {
    let rawName = voiceName;
    if(!rawName) rawName = prompt("Nombre del ejercicio (Ej: Press de banca):");
    if (!rawName) return;

    // Validación de existencia e historial
    const finalName = getStandardName(rawName);

    const data = { 
        perfil: currentUser, 
        ejercicio: finalName, 
        series: [{ peso: voiceWeight, reps: voiceReps, asistidas: '', dropset: false }],
        fecha: new Date().toISOString() 
    };
    
    const docRef = await addDoc(collection(db, "entrenamientos"), data);
    allExercises.unshift({ id: docRef.id, ...data });
    renderToday();
    renderProgressCharts(); // Actualiza gráfica si es ejercicio nuevo
};

window.editExercise = async function(id, oldName) {
    const newName = prompt("Nuevo nombre:", oldName);
    if (newName && newName !== oldName) {
        await updateDoc(doc(db, "entrenamientos", id), { ejercicio: newName.charAt(0).toUpperCase() + newName.slice(1).toLowerCase() });
        loadData();
    }
};

window.deleteExercise = async function(id) {
    if (confirm("¿Eliminar este ejercicio?")) {
        await deleteDoc(doc(db, "entrenamientos", id));
        allExercises = allExercises.filter(ex => ex.id !== id);
        renderToday();
        renderProgressCharts();
    }
};

// === PESTAÑAS E HISTORIAL ===
window.openTab = function(tabId) {
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    event.currentTarget.classList.add('active');
};

function renderHistory() {
    const container = document.getElementById('history-list');
    container.innerHTML = '';
    
    const todayStr = new Date().toLocaleDateString('es-ES');
    
    // Ignorar los de hoy para el historial
    const historyDocs = allExercises.filter(ex => new Date(ex.fecha).toLocaleDateString('es-ES') !== todayStr);
    
    if(historyDocs.length === 0) {
        container.innerHTML = '<p style="color:gray;">Aún no hay días pasados registrados.</p>';
        return;
    }

    const grouped = {};
    historyDocs.forEach(ex => {
        const dateStr = new Date(ex.fecha).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
        if(!grouped[dateStr]) grouped[dateStr] = [];
        grouped[dateStr].push(ex);
    });

    for (const [date, exercises] of Object.entries(grouped)) {
        let exListHTML = exercises.map(e => {
            let maxW = 0;
            let setsCount = e.series ? e.series.length : 0;
            if(e.series) e.series.forEach(s => { if(Number(s.peso) > maxW) maxW = Number(s.peso); });
            
            return `<li><strong style="color:var(--text-main)">${e.ejercicio}</strong>: ${setsCount} series <span style="color:var(--text-muted)">(Max: <strong style="color:var(--ph-orange)">${maxW}kg</strong>)</span></li>`;
        }).join('');

        container.innerHTML += `
            <div class="history-card">
                <h4>${date.toUpperCase()}</h4>
                <ul class="history-ul">${exListHTML}</ul>
            </div>
        `;
    }
}

// === GRÁFICAS DE PROGRESO (Chart.js) ===
function renderProgressCharts() {
    const container = document.getElementById('progress-list');
    container.innerHTML = '';

    // Destruir gráficas viejas para evitar errores de renderizado
    Object.values(window.gymCharts).forEach(chart => chart.destroy());
    window.gymCharts = {};

    // Agrupar datos por ejercicio (ordenado cronológicamente)
    const exData = {};
    const sortedDocs = [...allExercises].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

    sortedDocs.forEach(ex => {
        const name = ex.ejercicio;
        let maxW = 0;
        if(ex.series) ex.series.forEach(s => { if(Number(s.peso) > maxW) maxW = Number(s.peso); });

        if(maxW > 0) {
            if(!exData[name]) exData[name] = { labels: [], weights: [] };
            const dateLabel = new Date(ex.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
            
            exData[name].labels.push(dateLabel);
            exData[name].weights.push(maxW);
        }
    });

    // Crear contenedores Canvas
    for (const [name, data] of Object.entries(exData)) {
        // Solo renderizar gráfica si hay al menos 2 entrenamientos para ver progreso
        if(data.weights.length > 0) {
            const chartId = 'chart-' + name.replace(/\s+/g, '-').toLowerCase();
            container.innerHTML += `
                <div class="progress-card">
                    <h3 style="color:var(--ph-orange); margin-bottom:10px; font-size:16px;">${name}</h3>
                    <canvas id="${chartId}" height="200"></canvas>
                </div>
            `;
        }
    }

    // Inicializar Chart.js (Le damos un microsegundo para que el HTML se inyecte)
    setTimeout(() => {
        for (const [name, data] of Object.entries(exData)) {
            if(data.weights.length > 0) {
                const chartId = 'chart-' + name.replace(/\s+/g, '-').toLowerCase();
                const ctx = document.getElementById(chartId);
                if(!ctx) continue;

                window.gymCharts[name] = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: data.labels,
                        datasets: [{
                            label: 'Peso Máximo (kg)',
                            data: data.weights,
                            borderColor: '#ffa31a',
                            backgroundColor: 'rgba(255, 163, 26, 0.2)',
                            borderWidth: 3,
                            tension: 0.3,
                            fill: true,
                            pointBackgroundColor: '#ffffff'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { ticks: { color: '#a0a0a0' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                            x: { ticks: { color: '#a0a0a0' }, grid: { display: false } }
                        }
                    }
                });
            }
        }
    }, 100);
}

// === COMANDO DE VOZ (Mejorado) ===
let recognition;

window.startVoiceCommand = function() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { alert("Tu navegador no soporta comandos de voz."); return; }

    recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = true;
    
    let finalTranscript = "";

    recognition.onstart = () => {
        document.getElementById('voice-indicator').classList.remove('hidden');
    };

    recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            finalTranscript += event.results[i][0].transcript;
        }
    };

    recognition.onend = async () => {
        document.getElementById('voice-indicator').classList.add('hidden');
        if(finalTranscript.trim() !== "") processVoiceText(finalTranscript);
    };

    recognition.start();
};

window.stopVoiceCommand = function() {
    if(recognition) recognition.stop(); // Esto dispara el evento onend de arriba automáticamente
};

// Parseo inteligente de texto
async function processVoiceText(text) {
    let lowerText = text.toLowerCase();
    
    // Extraer pesos y reps buscando números seguidos de palabras clave
    const weightMatch = lowerText.match(/(\d+)\s*(kilos|kilo|kg|peso)/);
    const repsMatch = lowerText.match(/(\d+)\s*(repeticiones|reps|repetición|veces)/);
    
    let weight = weightMatch ? weightMatch[1] : '';
    let reps = repsMatch ? repsMatch[1] : '';
    
    // Limpiar el texto para dejar solo el nombre del ejercicio
    let rawName = lowerText
        .replace(weightMatch ? weightMatch[0] : '', '')
        .replace(repsMatch ? repsMatch[0] : '', '')
        .replace(/(con|dropset|serie|ayuda)/g, '')
        .trim();

    if(rawName.length > 2) {
        await addNewExercisePrompt(rawName, weight, reps);
    } else {
        alert("No pude escuchar el nombre del ejercicio. Intenta de nuevo.");
    }
}