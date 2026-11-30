import {
  Navigate,
  Outlet,
} from "react-router";

import { useAuth } from "../../context/useAuth.js";

import LoadingScreen from "../common/LoadingScreen.jsx";


function GuestRoute() {

  const {
    user,
    isCheckingSession,
  } = useAuth();


  // STEP 1: Wait for session restoration.
  if (isCheckingSession) {
    return <LoadingScreen />;
  }


  // STEP 2: Authenticated users don't need guest pages.
  if (user) {
    return (
      <Navigate
        to="/dashboard"
        replace
      />
    );
  }


  // STEP 3: Allow unauthenticated users to access
  // the matching guest page.
  return <Outlet />;

}

export default GuestRoute;