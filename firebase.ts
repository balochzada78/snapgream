import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyC5kraKzfIumOMoKw5AF1_dcO1eqGBHOYs",
  authDomain: "snapgream.firebaseapp.com",
  databaseURL: "https://snapgream-default-rtdb.firebaseio.com",
  projectId: "snapgream",
  storageBucket: "snapgream.firebasestorage.app",
  messagingSenderId: "447030115928",
  appId: "1:447030115928:web:75a3b1bab85aaa31db542d"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const database = getDatabase(app);
export const storage = getStorage(app);