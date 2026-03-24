import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  doc, 
  onSnapshot, 
  setDoc, 
  collection,
  query,
  getDocs,
  addDoc,
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken,
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  User, Users, CheckCircle2, Link, LogIn, Heart, 
  Loader2, MessageCircle, History, ArrowLeft, Archive, Trash2, Calendar, Plus
} from 'lucide-react';

const firebaseConfig = {
  apiKey: "AIzaSyB9MmkS_MfhLIljpwQ9HfWsQZqly4GHsR8",
  authDomain: "better-5.firebaseapp.com",
  projectId: "better-5",
  storageBucket: "better-5.firebasestorage.app",
  messagingSenderId: "487796495266",
  appId: "1:487796495266:web:7e4e57262a962847b558fb"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'nuestro-diario-tareas-v2';

// Estructura inicial de una tarea vacía
const createEmptyTasks = () => Array(5).fill(null).map(() => ({
  text: "",
  completed: false,
  comment: ""
}));

const TaskItem = React.memo(({ role, index, data, updateTask, removeTask, activeComment, setActiveComment }) => (
  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 transition-all hover:shadow-md">
    <div className="flex items-center gap-3">
      <button 
        onClick={() => updateTask(role, index, 'completed', !data.completed)}
        className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
          data.completed ? (role === 'user1' ? 'bg-blue-500 text-white' : 'bg-purple-500 text-white') : 'bg-gray-100 text-gray-400'
        }`}
      >
        <CheckCircle2 size={18} />
      </button>
      <input 
        type="text"
        value={data.text}
        onChange={(e) => updateTask(role, index, 'text', e.target.value)}
        placeholder={`Tarea ${index + 1}...`}
        className={`flex-grow bg-transparent border-none focus:ring-0 text-sm font-medium ${data.completed ? 'line-through text-gray-400' : 'text-gray-700'}`}
      />
      <button 
        onClick={() => removeTask(role, index)}
        className="p-2 text-gray-300 hover:text-rose-500 transition-colors rounded-lg hover:bg-rose-50"
      >
        <Trash2 size={18} />
      </button>
      <button 
        onClick={() => setActiveComment(activeComment.role === role && activeComment.index === index ? {role: null, index: null} : {role, index})}
        className={`p-2 rounded-lg transition-colors ${data.comment ? 'text-rose-500 bg-rose-50' : 'text-gray-300 hover:bg-gray-50'}`}
      >
        <MessageCircle size={18} />
      </button>
    </div>
    
    {(activeComment.role === role && activeComment.index === index) || data.comment ? (
      <div className={`mt-2 overflow-hidden transition-all ${activeComment.role === role && activeComment.index === index ? 'max-h-24' : 'max-h-0'}`}>
        <textarea 
          value={data.comment}
          onChange={(e) => updateTask(role, index, 'comment', e.target.value)}
          placeholder="Añadir comentario o nota..."
          className="w-full p-3 bg-gray-50 border-none rounded-xl text-xs text-gray-600 focus:ring-0 resize-none h-16"
        />
      </div>
    ) : null}
    
    {!activeComment.role && data.comment && (
      <p className="mt-1 px-11 text-[11px] text-gray-400 italic truncate">"{data.comment}"</p>
    )}
  </div>
));

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('main'); // 'main' o 'history'
  const [coupleId, setCoupleId] = useState(localStorage.getItem('coupleId') || '');
  const [isJoined, setIsJoined] = useState(!!localStorage.getItem('coupleId'));
  const [tasks, setTasks] = useState({
    user1: createEmptyTasks(),
    user2: createEmptyTasks()
  });
  const [historyItems, setHistoryItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState('');
  const [activeComment, setActiveComment] = useState({ role: null, index: null });
  const saveTimeoutRef = useRef(null);

  // 1. Auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) { 
        console.error("Error de autenticación:", error); 
        setAuthLoading(false);
      }
    };
    initAuth();
    return onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
  }, []);

  // 2. Firestore Sync
  useEffect(() => {
    // Esperamos a que la autenticación responda primero
    if (authLoading) return;

    if (!user || !isJoined || !coupleId) {
      setLoading(false);
      return;
    }

    const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'registros', coupleId);
    return onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setTasks({
          user1: data.tasks?.user1 || createEmptyTasks(),
          user2: data.tasks?.user2 || createEmptyTasks()
        });
      }
      setLoading(false);
    }, (error) => {
      console.error("Error de Firestore:", error);
      setLoading(false);
    });
  }, [user, isJoined, coupleId, authLoading]);

  // 3. Cargar Historial
  const loadHistory = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const historyCol = collection(db, 'artifacts', appId, 'public', 'data', 'registros', coupleId, 'history');
      const q = query(historyCol, orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setHistoryItems(items);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => {
    if (view === 'history') loadHistory();
  }, [view]);

  const handleJoin = (e) => {
    e.preventDefault();
    const cleanId = coupleId.trim().toLowerCase();
    if (cleanId) {
      localStorage.setItem('coupleId', cleanId);
      setCoupleId(cleanId);
      setIsJoined(true);
    }
  };

  const saveTasksToFirebase = async (newTasks) => {
    setSaveStatus('Guardando...');
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'registros', coupleId);
        await setDoc(docRef, { tasks: newTasks }, { merge: true });
        setSaveStatus('Guardado');
      } catch (e) { setSaveStatus('Error'); }
    }, 1000); // Retrasa el guardado 1 segundo tras la última escritura
  };

  const updateTask = (role, index, field, value) => {
    const newTasks = {
      ...tasks,
      [role]: tasks[role].map((task, i) => 
        i === index ? { ...task, [field]: value } : task
      )
    };
    setTasks(newTasks);
    saveTasksToFirebase(newTasks);
  };

  const addTask = (role) => {
    const newTasks = {
      ...tasks,
      [role]: [...tasks[role], { text: "", completed: false, comment: "" }]
    };
    setTasks(newTasks);
    saveTasksToFirebase(newTasks);
  };

  const removeTask = (role, index) => {
    const newTasks = {
      ...tasks,
      [role]: tasks[role].filter((_, i) => i !== index)
    };
    setTasks(newTasks);
    saveTasksToFirebase(newTasks);
  };

  const archiveDay = async () => {
    if (!confirm("¿Deseas archivar el día de hoy y empezar de cero?")) return;
    
    setLoading(true);
    try {
      const historyCol = collection(db, 'artifacts', appId, 'public', 'data', 'registros', coupleId, 'history');
      const cleanTasks = {
        user1: tasks.user1.filter(t => t.text.trim() !== ""),
        user2: tasks.user2.filter(t => t.text.trim() !== "")
      };
      await addDoc(historyCol, {
        tasks: cleanTasks,
        date: new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
        createdAt: serverTimestamp()
      });
      
      const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'registros', coupleId);
      const freshTasks = { user1: createEmptyTasks(), user2: createEmptyTasks() };
      await setDoc(docRef, { tasks: freshTasks });
      setTasks(freshTasks);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  // Solo evaluamos las tareas que realmente tienen texto escrito
  const filledTasksUser1 = tasks.user1.filter(t => t.text.trim() !== "");
  const filledTasksUser2 = tasks.user2.filter(t => t.text.trim() !== "");
  const hasTasks = filledTasksUser1.length > 0 || filledTasksUser2.length > 0;
  const allDone = hasTasks && 
                  filledTasksUser1.every(t => t.completed) && 
                  filledTasksUser2.every(t => t.completed);

  if (!isJoined) {
    return (
      <div className="min-h-screen bg-rose-50 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-[2.5rem] shadow-2xl p-10 border border-rose-100">
          <div className="text-center mb-10">
            <div className="bg-rose-500 w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-rose-200 rotate-3 transition-transform hover:rotate-0">
              <Heart className="text-white w-10 h-10 fill-current" />
            </div>
            <h1 className="text-3xl font-black text-gray-800 tracking-tight">Nuestro Diario</h1>
            <p className="text-gray-500 mt-3 text-lg">Un espacio para dos.</p>
          </div>
          <form onSubmit={handleJoin} className="space-y-6">
            <input 
              type="text" value={coupleId} onChange={(e) => setCoupleId(e.target.value)}
              placeholder="Vuestro código secreto..."
              className="w-full px-6 py-4 rounded-2xl bg-gray-50 border-2 border-transparent focus:bg-white focus:border-rose-400 focus:ring-0 outline-none transition-all text-lg font-medium text-center"
              required
            />
            <button type="submit" className="w-full bg-rose-500 hover:bg-rose-600 text-white font-bold py-4 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-3 text-lg">
              <LogIn size={22} /> Entrar
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-rose-500" /></div>;

  return (
    <div className="min-h-screen bg-[#f8f9fc] font-sans pb-24">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-100 sticky top-0 z-20 px-6 py-4">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4">
            {view === 'history' && (
              <button onClick={() => setView('main')} className="p-2 hover:bg-gray-100 rounded-full"><ArrowLeft size={20} /></button>
            )}
            <div>
              <h1 className="font-extrabold text-gray-900 text-xl">{view === 'main' ? 'Día Actual' : 'Nuestro Historial'}</h1>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{coupleId}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {view === 'main' ? (
              <button 
                onClick={() => setView('history')}
                className="bg-white border border-gray-200 p-2.5 rounded-2xl text-gray-600 shadow-sm hover:bg-gray-50 transition-all flex items-center gap-2 text-sm font-bold"
              >
                <History size={18} /> <span className="hidden sm:inline">Historial</span>
              </button>
            ) : (
              <span className="text-xs text-gray-400 font-medium">Recuerdos guardados</span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4">
        {view === 'main' ? (
          <>
            <div className="grid md:grid-cols-2 gap-8 mt-4">
              <section>
                <div className="flex items-center gap-3 mb-6 px-2">
                  <div className="bg-blue-500 p-2 rounded-xl text-white shadow-md"><User size={20} /></div>
                  <h2 className="text-lg font-bold text-gray-800">Mis Tareas</h2>
                </div>
                <div className="space-y-3">
                {tasks.user1.map((t, idx) => <TaskItem key={`u1-${idx}`} role="user1" index={idx} data={t} updateTask={updateTask} removeTask={removeTask} activeComment={activeComment} setActiveComment={setActiveComment} />)}
                </div>
                <button onClick={() => addTask('user1')} className="mt-4 w-full py-3 border-2 border-dashed border-gray-200 rounded-xl text-gray-400 font-bold text-sm flex items-center justify-center gap-2 hover:border-blue-400 hover:text-blue-500 transition-colors">
                  <Plus size={18} /> Añadir Tarea
                </button>
              </section>

              <section>
                <div className="flex items-center gap-3 mb-6 px-2">
                  <div className="bg-purple-500 p-2 rounded-xl text-white shadow-md"><Users size={20} /></div>
                  <h2 className="text-lg font-bold text-gray-800">Tareas de mi Esposo</h2>
                </div>
                <div className="space-y-3">
                {tasks.user2.map((t, idx) => <TaskItem key={`u2-${idx}`} role="user2" index={idx} data={t} updateTask={updateTask} removeTask={removeTask} activeComment={activeComment} setActiveComment={setActiveComment} />)}
                </div>
                <button onClick={() => addTask('user2')} className="mt-4 w-full py-3 border-2 border-dashed border-gray-200 rounded-xl text-gray-400 font-bold text-sm flex items-center justify-center gap-2 hover:border-purple-400 hover:text-purple-500 transition-colors">
                  <Plus size={18} /> Añadir Tarea
                </button>
              </section>
            </div>

            {/* Acciones de Día */}
            <div className="mt-12 flex flex-col items-center gap-4">
              <button 
                onClick={archiveDay}
                className={`${allDone ? 'bg-green-500 hover:bg-green-600 shadow-green-100 animate-bounce' : 'bg-gray-800 hover:bg-gray-900 shadow-gray-200'} text-white font-black px-8 py-4 rounded-[2rem] shadow-xl flex items-center gap-3 transition-all`}
              >
                <Archive size={24} /> {allDone ? '¡Completar y Archivar Día!' : 'Archivar Día Actual'}
              </button>
              <button 
                onClick={() => { localStorage.removeItem('coupleId'); window.location.reload(); }}
                className="text-xs text-gray-300 hover:text-rose-500 underline"
              >
                Salir del espacio
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-6 mt-4">
            {historyItems.length === 0 ? (
              <div className="text-center py-20">
                <Calendar size={48} className="mx-auto text-gray-200 mb-4" />
                <p className="text-gray-400">Aún no hay días guardados en el historial.</p>
              </div>
            ) : (
              historyItems.map((item) => (
                <div key={item.id} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                  <div className="flex justify-between items-center mb-6 border-b border-gray-50 pb-4">
                    <h3 className="font-black text-gray-800 capitalize flex items-center gap-2">
                      <Calendar size={18} className="text-rose-400" />
                      {item.date}
                    </h3>
                    <span className="bg-green-50 text-green-600 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest">Día Completado</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h4 className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-3">Tú</h4>
                      <ul className="space-y-2">
                        {item.tasks.user1.map((t, i) => (
                          <li key={i} className="text-xs text-gray-600 bg-blue-50/50 p-2 rounded-xl">
                            <span className="font-bold mr-2 text-blue-300">{i+1}</span> {t.text}
                            {t.comment && <div className="mt-1 pl-4 text-[10px] italic text-blue-400">"{t.comment}"</div>}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-[10px] font-black text-purple-500 uppercase tracking-widest mb-3">Él</h4>
                      <ul className="space-y-2">
                        {item.tasks.user2.map((t, i) => (
                          <li key={i} className="text-xs text-gray-600 bg-purple-50/50 p-2 rounded-xl">
                            <span className="font-bold mr-2 text-purple-300">{i+1}</span> {t.text}
                            {t.comment && <div className="mt-1 pl-4 text-[10px] italic text-purple-400">"{t.comment}"</div>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Floating Save Status */}
      <div className="fixed bottom-6 right-6 z-30">
        <div className={`px-4 py-2 rounded-full shadow-lg text-xs font-bold transition-all ${
          saveStatus === 'Guardado' ? 'bg-green-500 text-white translate-y-0' : 'bg-blue-500 text-white opacity-0 translate-y-4'
        }`}>
          {saveStatus}
        </div>
      </div>

      <style>{`
        input { font-size: 16px !important; }
        body { 
          -webkit-tap-highlight-color: transparent;
        }
      `}</style>
    </div>
  );
}