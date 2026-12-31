import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyB3d3c-quf8HdGZwxPGrRomMQIm-kIMoDY",
    authDomain: "mealmate-a4b15.firebaseapp.com",
    projectId: "mealmate-a4b15",
    storageBucket: "mealmate-a4b15.firebasestorage.app",
    messagingSenderId: "3566258980",
    appId: "1:3566258980:web:47bf63f6a1d03ff7dd41b1"
};

const firebaseApp = initializeApp(firebaseConfig);

const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();

export { auth, googleProvider };