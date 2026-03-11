import axios from "axios";

const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || "http://localhost:9000/api";

const API = axios.create({ baseURL: API_BASE_URL });

console.log("API Base URL:", API_BASE_URL);

// Legacy
export const createDocument = (data) => API.post("/create-document", data);
export const signDocument = (data) => API.post("/sign-document", data);
export const getStatus = (id) => API.get(`/status/${id}`);

// Embedded signing flow
export const createEmbedSignRequest = (data) => API.post("/sign-embed", data);
export const refreshEmbedSignUrl = (requestId) =>
  API.get(`/sign-embed/${requestId}/url`);
export const getSignStatus = (requestId) =>
  API.get(`/sign-status/${requestId}`);
