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

// Inicializar Firebase y Firestore
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Variables globales de estado
let currentUser = null;
let currentExercises = [];

// === GESTIÓN DE PERFILES ===
window.selectProfile = function(name) {
    currentUser = name;
    localStorage.setItem('gymhub_profile', name);
    document.getElementById('current-user').innerText = name;
    document.getElementById('profile-modal').classList.remove('active');
    loadUserRoutine();
};

// Verificar sesión local al cargar
window.addEventListener('DOMContentLoaded', () => {
    const savedProfile = localStorage.getItem('gymhub_profile');
    if (savedProfile) {
        selectProfile(savedProfile);
    }
    document.getElementById('current-date').innerText = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
});

// === LEER DATOS DESDE FIREBASE (Semana anterior / Rutina activa) ===
async function loadUserRoutine() {
    if (!currentUser) return;
    
    const exerciseListDiv = document.getElementById('exercise-list');
    exerciseListDiv.innerHTML = '<p class="text-muted">Cargando rutina desde la nube...</p>';

    try {
        // Buscamos los ejercicios guardados para este perfil ordenados por fecha
        const q = query(
            collection(db, "entrenamientos"), 
            where("perfil", "==", currentUser),
            orderBy("fecha", "desc")
        );
        
        const querySnapshot = await getDocs(q);
        currentExercises = [];
        
        // Mapeamos los documentos devueltos
        querySnapshot.forEach((doc) => {
            currentExercises.push({ id: doc.id, ...doc.data() });
        });

        // Filtrar para mostrar solo los ejercicios más recientes (Última sesión)
        // Si es la primera vez que entran, estará vacío
        renderExercises();
        
    } catch (error) {
        console.error("Error al cargar datos de Firebase: ", error);
        exerciseListDiv.innerHTML = '<p class="text-muted">Error al conectar con la nube.</p>';
    }
}

// === RENDERIZAR INTERFAZ ===
function renderExercises() {
    const exerciseListDiv = document.getElementById('exercise-list');
    exerciseListDiv.innerHTML = '';

    if (currentExercises.length === 0) {
        exerciseListDiv.innerHTML = '<p class="text-muted">No hay ejercicios. ¡Añade el primero para empezar la semana 1!</p>';
        return;
    }

    currentExercises.forEach((ex) => {
        const card = document.createElement('div');
        card.className = 'exercise-card';
        card.dataset.id = ex.id;
        
        // Adjuntar eventos de gestos táctiles (Swipe)
        card.addEventListener('touchstart', handleTouchStart, false);
        card.addEventListener('touchend', (e) => handleTouchEnd(e, card), false);

        card.innerHTML = `
            <div class="exercise-header">
                <h3>${ex.ejercicio}</h3>
                <span class="text-muted" style="font-size: 12px;">Previo: ${ex.peso || 0}kg x ${ex.repeticiones || 0}</span>
            </div>
            <div class="set-row">
                <input type="number" id="peso-${ex.id}" placeholder="${ex.peso || 'Kg'}" class="input-dark" value="${ex.peso || ''}">
                <input type="number" id="reps-${ex.id}" placeholder="${ex.repeticiones || 'Reps'}" class="input-dark" value="${ex.repeticiones || ''}">
                <input type="number" id="asist-${ex.id}" placeholder="Ayuda" class="input-dark" value="${ex.asistidas || ''}">
                <label class="checkbox-container">
                    Drop
                    <input type="checkbox" id="drop-${ex.id}" ${ex.dropset ? 'checked' : ''}>
                </label>
                <button class="btn-check" onclick="saveSet('${ex.id}')"><i class="fas fa-check"></i></button>
            </div>
            <button class="btn-panic" onclick="triggerPanic('${ex.id}')"><i class="fas fa-fire"></i> Fallo Muscular</button>
        `;
        exerciseListDiv.appendChild(card);
    });
}

// === ESCRIBIR / ACTUALIZAR EN FIREBASE ===
window.addNewExercisePrompt = async function() {
    const name = prompt("Nombre del nuevo ejercicio:");
    if (!name) return;

    const newExerciseData = {
        perfil: currentUser,
        ejercicio: name,
        peso: 0,
        repeticiones: 0,
        asistidas: 0,
        dropset: false,
        fallo: false,
        fecha: new Date().toISOString()
    };

    try {
        // Guardar nuevo documento en Cloud Firestore
        const docRef = await addDoc(collection(db, "entrenamientos"), newExerciseData);
        currentExercises.unshift({ id: docRef.id, ...newExerciseData });
        renderExercises();
    } catch (e) {
        console.error("Error al añadir documento: ", e);
    }
};

window.saveSet = async function(id) {
    const peso = document.getElementById(`peso-${id}`).value;
    const reps = document.getElementById(`reps-${id}`).value;
    const asist = document.getElementById(`asist-${id}`).value;
    const drop = document.getElementById(`drop-${id}`).checked;

    try {
        const docRef = doc(db, "entrenamientos", id);
        await updateDoc(docRef, {
            peso: Number(peso),
            repeticiones: Number(reps),
            asistidas: Number(asist),
            dropset: drop,
            fecha: new Date().toISOString()
        });
        
        // Iniciar temporizador de descanso simulado
        startRestTimer();
    } catch (e) {
        console.error("Error al actualizar: ", e);
    }
};

window.triggerPanic = function(id) {
    alert("¡Serie registrada al Fallo Muscular!");
    // Aquí puedes añadir lógica de actualización si quieres guardar un flag "fallo: true"
};

// === CRONÓMETRO DE DESCANSO ===
function startRestTimer() {
    const timerDiv = document.getElementById('rest-timer');
    const timeLeftSpan = document.getElementById('time-left');
    timerDiv.classList.remove('hidden');
    
    let time = 90; // 90 segundos
    const interval = setInterval(() => {
        let minutes = Math.floor(time / 60);
        let seconds = time % 60;
        timeLeftSpan.innerText = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        
        if (time <= 0) {
            clearInterval(interval);
            timerDiv.classList.add('hidden');
            if (navigator.vibrate) navigator.vibrate(200); // Vibración móvil
        }
        time--;
    }, 1000);
}

// === PESTAÑAS E INCÓGNITO ===
window.openTab = function(tabId) {
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');
    event.currentTarget.classList.add('active');
};

window.toggleIncognito = function() {
    document.body.classList.toggle('incognito');
};

// === DETECCIÓN DE GESTOS (SWIPE) ===
let touchStartX = 0;
let touchEndX = 0;

function handleTouchStart(e) {
    touchStartX = e.changedTouches[0].screenX;
}

async function handleTouchEnd(e, element) {
    touchEndX = e.changedTouches[0].screenX;
    const diff = touchEndX - touchStartX;
    const threshold = 60;
    const docId = element.dataset.id;

    if (diff < -threshold) {
        // Swipe Izquierda -> Eliminar ejercicio de Firebase
        if (confirm("¿Quieres eliminar este ejercicio de tu rutina?")) {
            await deleteDoc(doc(db, "entrenamientos", docId));
            currentExercises = currentExercises.filter(ex => ex.id !== docId);
            renderExercises();
        }
    } else if (diff > threshold) {
        // Swipe Derecha -> Cambiar nombre del ejercicio en Firebase
        const newName = prompt("¿Por cuál ejercicio quieres cambiarlo?");
        if (newName) {
            await updateDoc(doc(db, "entrenamientos", docId), { ejercicio: newName });
            const item = currentExercises.find(ex => ex.id === docId);
            if (item) item.ejercicio = newName;
            renderExercises();
        }
    }
}