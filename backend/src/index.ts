import "dotenv/config";

async function main() {
  // imported after dotenv so the database and storage settings are already in the environment
  const { createApp } = await import("./app.js");
  const { firebaseVerify } = await import("./auth.js");
  const db = await import("./db.js");
  const storage = await import("./storage.js");
  const project = process.env.FIREBASE_PROJECT_ID;
  if (!project) throw new Error("FIREBASE_PROJECT_ID is not set");
  await db.init();
  await storage.init();
  const port = process.env.PORT || 5000;
  createApp(firebaseVerify(project)).listen(port, () => console.log(`All About Craft BD API on port ${port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
