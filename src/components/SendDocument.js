import React, { useState } from "react";
import { createDocument, signDocument } from "../api";

export default function SendDocument() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    address: "",
    phone: "",
  });
  const [documentCreated, setDocumentCreated] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleCreateDocument = async () => {
    if (!formData.name || !formData.email) {
      alert("Please fill in at least Name and Email");
      return;
    }

    setLoading(true);
    try {
      const res = await createDocument(formData);
      console.log("Document created:", res.data);
      setDocumentCreated(true);
      alert("Document created successfully!");
    } catch (error) {
      console.error("Error creating document:", error);
      alert("Failed to create document: " + error.message);
    }
    setLoading(false);
  };

  const handleSignDocument = async () => {
    setLoading(true);
    try {
      const res = await signDocument(formData);
      console.log("Document sent for signing:", res.data);

      const requestStatus =
        res?.data?.requests?.status || res?.data?.requests?.request_status;
      const isDraft =
        typeof requestStatus === "string" &&
        requestStatus.toUpperCase() === "DRAFT";

      if (res?.data?.manual_send_required) {
        alert(
          "Draft created in Zoho Sign, but your current Zoho plan does not allow sending via API. Please open Zoho Sign dashboard and send this draft manually.",
        );
      } else if (isDraft) {
        alert(
          "Request created as draft in Zoho Sign. Open Zoho Sign and send it manually to trigger email.",
        );
      } else {
        alert("Document sent! Check your email.");
      }
    } catch (error) {
      console.error("Error signing document:", error);
      const errorMessage =
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message;
      alert("Failed to send document for signing: " + errorMessage);
    }
    setLoading(false);
  };

  return (
    <div style={{ padding: "20px", maxWidth: "600px", margin: "0 auto" }}>
      <h2>Create & Sign Document</h2>

      <div style={{ marginBottom: "20px" }}>
        <h3>Step 1: Fill Form Data</h3>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <input
            name="name"
            placeholder="Full Name *"
            value={formData.name}
            onChange={handleChange}
            style={{ padding: "8px", fontSize: "14px" }}
          />
          <input
            name="email"
            type="email"
            placeholder="Email *"
            value={formData.email}
            onChange={handleChange}
            style={{ padding: "8px", fontSize: "14px" }}
          />
          <input
            name="company"
            placeholder="Company"
            value={formData.company}
            onChange={handleChange}
            style={{ padding: "8px", fontSize: "14px" }}
          />
          <input
            name="address"
            placeholder="Address"
            value={formData.address}
            onChange={handleChange}
            style={{ padding: "8px", fontSize: "14px" }}
          />
          <input
            name="phone"
            placeholder="Phone"
            value={formData.phone}
            onChange={handleChange}
            style={{ padding: "8px", fontSize: "14px" }}
          />
        </div>

        <button
          onClick={handleCreateDocument}
          disabled={loading}
          style={{
            marginTop: "15px",
            padding: "10px 20px",
            backgroundColor: "#4CAF50",
            color: "white",
            border: "none",
            borderRadius: "4px",
            cursor: loading ? "not-allowed" : "pointer",
            fontSize: "16px",
          }}
        >
          {loading ? "Creating..." : "Create Document"}
        </button>
      </div>

      {documentCreated && (
        <div
          style={{
            marginTop: "30px",
            padding: "20px",
            backgroundColor: "#f0f0f0",
            borderRadius: "8px",
          }}
        >
          <h3>Step 2: Sign Document</h3>
          <p style={{ marginBottom: "15px" }}>
            ✅ Document created successfully!
          </p>
          <p style={{ fontSize: "14px", marginBottom: "15px" }}>
            The document has been generated with your information.
          </p>
          <button
            onClick={handleSignDocument}
            disabled={loading}
            style={{
              padding: "10px 20px",
              backgroundColor: "#2196F3",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: loading ? "not-allowed" : "pointer",
              fontSize: "16px",
            }}
          >
            {loading ? "Sending..." : "Sign with Zoho Sign"}
          </button>
        </div>
      )}
    </div>
  );
}
