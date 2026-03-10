import axios from "axios";

const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || "http://localhost:9000/api";

const API = axios.create({
  baseURL: API_BASE_URL,
});
console.log("API Base URL:", API_BASE_URL);
export const createDocument = (data) => API.post("/create-document", data);

export const signDocument = (data) => API.post("/sign-document", data);

export const getStatus = (id) => API.get(`/status/${id}`);
