// Prints a new OPS_SECRET_KEY. Set it ONCE in Vercel (Settings → Environment Variables) before
// adding clients, keep a private copy, and never change it afterwards.
import { randomBytes } from "node:crypto";
console.log(randomBytes(32).toString("base64"));
