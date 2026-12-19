// One browser bundle: the compat API the shim uses, plus Firebase AI Logic (Gemini).
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { getApp } from 'firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
window.firebase = firebase;
window.__fbai = { getApp, getAI, getGenerativeModel, GoogleAIBackend, initializeAppCheck, ReCaptchaV3Provider };
