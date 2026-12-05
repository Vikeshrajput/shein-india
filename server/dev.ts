process.env.DEMO_OTP_ENABLED = "true";

import("./index").catch((error: unknown) => {
  console.error("Could not start the development API.", error);
  process.exitCode = 1;
});
