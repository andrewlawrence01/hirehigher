// FIREBASE JAVASCRIPT DO NOT DELETE - MOLLI >:(

// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-ai.js";
import { getFirestore, collection, addDoc, query, orderBy, getDocs, serverTimestamp, doc, deleteDoc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyBtciBVV4S0wmyhtg_Gqx3iNmoMOVIEChs",
    authDomain: "hirehigher-e3ae2.firebaseapp.com",
    projectId: "hirehigher-e3ae2",
    storageBucket: "hirehigher-e3ae2.firebasestorage.app",
    messagingSenderId: "993932231802",
    appId: "1:993932231802:web:d23d3a7f71eda1c40c27c3"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// FIREBASE JAVASCRIPT DO NOT DELETE - MOLLI >:(

// ---------- GOOGLE SIGN-IN ----------
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

window.checkFirebaseClaims = async () => {
    const user = auth.currentUser;

    if (!user) {
        console.log("No signed-in Firebase user.");
        return;
    }

    const tokenResult = await user.getIdTokenResult(true);

    console.log("Role claim:", tokenResult.claims.role);
    console.log("All claims:", JSON.stringify(tokenResult.claims, null, 2));
};

window.signInWithGoogle = async () => {
    try {
        const result = await signInWithPopup(auth, googleProvider);

        // Redirect to the Hire Higher home page after successful sign-in.
        window.location.href =
            "https://andrewlawrence01.github.io/hirehigher/";

        return result.user;

    } catch (e) {
        console.error(e.code, e.message);
        return null;
    }
};

window.signOutUser = () => signOut(auth);

// Updates the page (sign-in button, header profile, profile form)
function updateAuthUI(user) {
    const $ = (id) => document.getElementById(id);

    if ($("signin-btn")) {
        $("signin-btn").style.display = user ? "none" : "inline-block";
    }

    if ($("signout-btn")) {
        $("signout-btn").style.display = user ? "inline-block" : "none";
    }

    if ($("user-info")) {
        $("user-info").style.display = user ? "flex" : "none";
    }

    if ($("user-name")) {
        $("user-name").textContent = user
            ? `Signed in as ${user.displayName}`
            : "";
    }

    if ($("user-photo")) {
        $("user-photo").src = user?.photoURL || "";
        $("user-photo").hidden = !user;
    }

    // Keep your existing profile form code below this point
}

// Lets header.js re-run the update after it injects the header
window.updateAuthUI = () => updateAuthUI(auth.currentUser);

// Runs on page load and whenever someone signs in or out
onAuthStateChanged(auth, (user) => {
  console.log(user ? `Signed in: ${user.displayName}` : "Signed out");
  updateAuthUI(user);
});


// ---------- AI INTERVIEW COACH ----------
const ai = getAI(app, { backend: new GoogleAIBackend() });

const model = getGenerativeModel(ai, {
  model: "gemini-3.5-flash-lite",
  systemInstruction: `You are a friendly, honest job interview coach.
  Ask ONE interview question at a time based on the job title given.
  After the user answers, give 2-3 sentences of concrete feedback
  (use the STAR method where relevant), then ask the next question.
  Keep the reply under 150 words. Stay on the topic of interview prep.

  Respond ONLY with JSON, no markdown, in this format:
  {"score": <integer 1-5 or null>, "tip": "<one short sentence of advice>", "reply": "<your feedback followed by your next question>"}

  Put your feedback and your next question together in "reply".
  Score the candidate's latest answer: 1 = off-topic/very weak, 2 = weak,
  3 = acceptable, 4 = good, 5 = excellent. Judge relevance, clarity,
  specificity, and concrete examples. Be a tough but fair grader.
  Use null for the score if the message isn't an interview answer
  (e.g. they're just telling you the job title).`,
    generationConfig: {
      maxOutputTokens: 800,
      responseMimeType: "application/json",
    },
});

// Writes short names for chats (plain text, not JSON)
const titleModel = getGenerativeModel(ai, {
  model: "gemini-3.5-flash-lite",
  systemInstruction: `You name chat conversations. Reply with ONLY a short title,
  2-5 words, Title Case, no quotes, no ending punctuation.
  Example: "Nurse Interview Practice" or "Barista Job Prep".`,
  generationConfig: { maxOutputTokens: 300 }, // room for the model's thinking + the title
});

let chat = model.startChat();

// ---------- SAVING CHATS ----------
const db = getFirestore(app);
let chatId = crypto.randomUUID();

// This browser's list of past chats
function getIndex() {
  try { return JSON.parse(localStorage.getItem("chatIndex")) || []; }
  catch { return []; }
}

function addToIndex(id, title) {
  try {
    const list = getIndex();
    if (list.some(c => c.id === id)) return;
    list.unshift({ id, title: title.slice(0, 40), createdAt: Date.now() });
    localStorage.setItem("chatIndex", JSON.stringify(list.slice(0, 50)));
  } catch (e) {}
}

// Changes a chat's name in the list and tells the page to redraw it
function renameInIndex(id, title) {
  try {
    const list = getIndex();
    const item = list.find(c => c.id === id);
    if (!item) return;
    item.title = title;
    item.named = true; // AI has named it, so stop asking
    localStorage.setItem("chatIndex", JSON.stringify(list));
    window.dispatchEvent(new Event("chats-updated"));
  } catch (e) {}
}

// Asks the AI for a short title based on the first exchange
async function generateTitle(id, userText, reply) {
  try {
    let coachText = reply;
    try { coachText = JSON.parse(reply).reply || reply; } catch {}
    const result = await titleModel.generateContent(
      `Name this interview practice chat.\nUser: ${userText}\nCoach: ${coachText}`
    );
    const title = result.response.text().trim().replace(/^["']|["'.]$/g, "").slice(0, 40);
    if (title) renameInIndex(id, title);
  } catch (e) {
    console.error("Title failed", e); // stays "New chat" and tries again next message
  }
}

async function saveMessage(role, text) {
  try {
    await addDoc(collection(db, "chats", chatId, "messages"), {
      role,
      text,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    console.error("Save failed", e);
  }
}

async function sendMessage(text) {
  const userText = text.slice(0, 2000);
  const id = chatId;                                  // remember which chat this is
  const entry = getIndex().find(c => c.id === id);
  const needsTitle = !entry || !entry.named;          // keep trying until the AI names it
  addToIndex(id, "New chat");                         // placeholder until the AI names it
  saveMessage("user", userText);
  try {
    const result = await chat.sendMessage(userText);
    const reply = result.response.text();
    saveMessage("model", reply);
    if (needsTitle) generateTitle(id, userText, reply); // no await, so the reply isn't delayed
    return reply;
  } catch (e) {
    console.error(e);
    return "The coach is busy right now. Please try again in a few minutes.";
  }
}

window.deleteChat = async (id) => {
  // 1. delete the saved messages from Firestore
  try {
    const snap = await getDocs(collection(db, "chats", id, "messages"));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
  } catch (e) {
    console.error("Delete failed", e);
  }

  // 2. remove it from this browser's list
  try {
    const list = getIndex().filter(c => c.id !== id);
    localStorage.setItem("chatIndex", JSON.stringify(list));
  } catch (e) {}
};

// ---------- PAST CHATS ----------
window.getPastChats = getIndex;

window.newChat = () => {
  chatId = crypto.randomUUID();
  chat = model.startChat();
};

window.openChat = async (id) => {
  try {
    const q = query(collection(db, "chats", id, "messages"), orderBy("createdAt"));
    const snap = await getDocs(q);
    const msgs = snap.docs.map(d => ({ role: d.data().role, text: d.data().text }));

    const hist = [...msgs];
    if (hist.length && hist[hist.length - 1].role === "user") hist.pop();

    chat = model.startChat({
      history: hist.map(m => ({ role: m.role, parts: [{ text: m.text }] })),
    });
    chatId = id;
    return msgs;
  } catch (e) {
    console.error(e);
    return [];
  }
};

window.sendMessage = sendMessage;