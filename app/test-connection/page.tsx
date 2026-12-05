"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function TestConnection() {
  const [message, setMessage] = useState("Testing connection...");

  useEffect(() => {
    async function testConnection() {
      const { error } = await supabase
        .from("connection_test")
        .select("*")
        .limit(1);

      if (error && error.code === "42P01") {
        setMessage("Connected to Supabase! Test table not created yet.");
      } else if (error) {
        setMessage("Connection error: " + error.message);
      } else {
        setMessage("Successfully connected to Supabase!");
      }
    }

    testConnection();
  }, []);

  return (
    <main style={{ padding: "40px", color: "white" }}>
      <h1>{message}</h1>
    </main>
  );
}