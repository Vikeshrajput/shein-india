process.env.DEMO_OTP_ENABLED = "true";

import("./index")
  .then(({ startServer }) => {
    startServer();
  })
  .catch((error: unknown) => {
    console.error("Could not start the development API.", error);
    process.exitCode = 1;
  });
