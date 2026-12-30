import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { UiLanguageSwitcher } from './components/UiLanguageSwitcher'
import { AuthProvider } from './context/AuthContext'
import { GameProvider } from './context/GameContext'
import { SurveyLanguageProvider } from './context/SurveyLanguageContext'
import { UiLanguageProvider } from './context/UiLanguageContext'
import DrawJoinPage from './pages/DrawJoinPage'
import GameOverPage from './pages/GameOverPage'
import HomePage from './pages/HomePage'
import HostCreatePage from './pages/HostCreatePage'
import HostDashboardPage from './pages/HostDashboardPage'
import HostDrawEditPage from './pages/HostDrawEditPage'
import HostDrawHomePage from './pages/HostDrawHomePage'
import HostDrawRoomPage from './pages/HostDrawRoomPage'
import HostLobbyPage from './pages/HostLobbyPage'
import HostLoginPage from './pages/HostLoginPage'
import HostPlayPage from './pages/HostPlayPage'
import HostSurveyEditPage from './pages/HostSurveyEditPage'
import HostSurveyHomePage from './pages/HostSurveyHomePage'
import HostSurveyPreviewPage from './pages/HostSurveyPreviewPage'
import HostSurveyQrPage from './pages/HostSurveyQrPage'
import HostSurveyResultsPage from './pages/HostSurveyResultsPage'
import JoinByPinPage from './pages/JoinByPinPage'
import PlayerPlayPage from './pages/PlayerPlayPage'
import SurveyFillPage from './pages/SurveyFillPage'

export default function App() {
  return (
    <UiLanguageProvider>
      <SurveyLanguageProvider>
        <AuthProvider>
          <GameProvider>
            <BrowserRouter>
              <div className="bg-kahoot-gradient flex justify-end px-4 pt-3 sm:hidden">
                <UiLanguageSwitcher />
              </div>
              <div className="hidden sm:fixed sm:right-4 sm:top-4 sm:z-50 sm:block">
                <UiLanguageSwitcher />
              </div>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/join/:pin" element={<JoinByPinPage />} />
                <Route path="/draw/:code" element={<DrawJoinPage />} />
                <Route path="/survey/:id" element={<SurveyFillPage />} />
                <Route path="/host/login" element={<HostLoginPage />} />
                <Route path="/host" element={<HostDashboardPage />} />
                <Route path="/host/create" element={<HostCreatePage />} />
                <Route path="/host/draw" element={<HostDrawHomePage />} />
                <Route path="/host/draw/list/:id" element={<HostDrawEditPage />} />
                <Route path="/host/draw/room/:code" element={<HostDrawRoomPage />} />
                <Route path="/host/survey" element={<HostSurveyHomePage />} />
                <Route path="/host/survey/:id/preview" element={<HostSurveyPreviewPage />} />
                <Route path="/host/survey/:id/qr" element={<HostSurveyQrPage />} />
                <Route path="/host/survey/:id/results" element={<HostSurveyResultsPage />} />
                <Route path="/host/survey/:id" element={<HostSurveyEditPage />} />
                <Route path="/host/lobby" element={<HostLobbyPage />} />
                <Route path="/host/play" element={<HostPlayPage />} />
                <Route path="/play" element={<PlayerPlayPage />} />
                <Route path="/game-over" element={<GameOverPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </GameProvider>
        </AuthProvider>
      </SurveyLanguageProvider>
    </UiLanguageProvider>
  )
}
