/* Route config, not a component file, so the fast-refresh rule doesn't apply here */
/* eslint-disable react-refresh/only-export-components */
import { lazy } from 'react'
import { Navigate } from 'react-router-dom'
import AppShell from '@/layouts/AppShell'
import RouteError from '@/components/system/RouteError'
import AuthShell from '@/components/auth/AuthShell'
import { GuestOnly, RequireAuth } from '@/components/auth/RequireAuth'
import HealthCheckProvider from '@/providers/HealthCheckProvider'

// Pages load on demand so the first screen stays small and fast on mobile data.
const Home = lazy(() => import('@/pages/Home'))
const Plan = lazy(() => import('@/pages/Plan'))
const HealthHub = lazy(() => import('@/pages/my/HealthHub'))
const NutritionHub = lazy(() => import('@/pages/my/NutritionHub'))
const WellnessHub = lazy(() => import('@/pages/my/WellnessHub'))
const ProgressPage = lazy(() => import('@/pages/my/ProgressPage'))
const WalletPage = lazy(() => import('@/pages/my/WalletPage'))
const CalculatorsPage = lazy(() => import('@/pages/my/CalculatorsPage'))
const NumbersPage = lazy(() => import('@/pages/my/NumbersPage'))
const GoalsPage = lazy(() => import('@/pages/my/GoalsPage'))
const FoodDiaryPage = lazy(() => import('@/pages/my/FoodDiaryPage'))
const AssistantPage = lazy(() => import('@/pages/my/AssistantPage'))
const RecordsPage = lazy(() => import('@/pages/my/RecordsPage'))
const Scan = lazy(() => import('@/pages/Scan'))
const CheckIn = lazy(() => import('@/pages/CheckIn'))
const Family = lazy(() => import('@/pages/Family'))
const FamilyPerson = lazy(() => import('@/pages/FamilyPerson'))
const FamilyJoin = lazy(() => import('@/pages/FamilyJoin'))
const WaterChallenge = lazy(() => import('@/pages/WaterChallenge'))
const ShuttleMeds = lazy(() => import('@/pages/ShuttleMeds'))
const Shop = lazy(() => import('@/pages/shop/ShopPage'))
const Product = lazy(() => import('@/pages/shop/ProductPage'))
const Basket = lazy(() => import('@/pages/shop/BasketPage'))
const Checkout = lazy(() => import('@/pages/shop/CheckoutPage'))
const Order = lazy(() => import('@/pages/shop/OrderPage'))
const Orders = lazy(() => import('@/pages/shop/OrdersPage'))
const Account = lazy(() => import('@/pages/AccountPage'))
const StaffLayout = lazy(() => import('@/components/staff/StaffLayout'))
const StaffOverview = lazy(() => import('@/pages/staff/StaffOverview'))
const StaffOrders = lazy(() => import('@/pages/staff/StaffOrders'))
const StaffAppointments = lazy(() => import('@/pages/staff/StaffAppointments'))
const StaffModeration = lazy(() => import('@/pages/staff/StaffModeration'))
const StaffContent = lazy(() => import('@/pages/staff/StaffContent'))
const StaffActivity = lazy(() => import('@/pages/staff/StaffActivity'))
const StaffWaitlist = lazy(() => import('@/pages/staff/StaffWaitlist'))
const StaffCatalogue = lazy(() => import('@/pages/staff/StaffCatalogue'))
const StaffRecipes = lazy(() => import('@/pages/staff/StaffRecipes'))
const StaffTeam = lazy(() => import('@/pages/staff/StaffTeam'))
const StaffPitch = lazy(() => import('@/pages/staff/StaffPitch'))
const StaffOrganisations = lazy(() => import('@/pages/staff/StaffOrganisations'))
const ProLayout = lazy(() => import('@/components/pro/ProLayout'))
const ProSchedule = lazy(() => import('@/pages/pro/ProSchedule'))
const ProConsultation = lazy(() => import('@/pages/pro/ProConsultation'))
const ProRoom = lazy(() => import('@/pages/pro/ProRoom'))
const ProClients = lazy(() => import('@/pages/pro/ProClients'))
const ProClient = lazy(() => import('@/pages/pro/ProClient'))
const ProEarnings = lazy(() => import('@/pages/pro/ProEarnings'))
const ProAvailability = lazy(() => import('@/pages/pro/ProAvailability'))
const OrgLayout = lazy(() => import('@/components/org/OrgLayout'))
const OrgOverview = lazy(() => import('@/pages/org/OrgOverview'))
const OrgInvite = lazy(() => import('@/pages/org/OrgInvite'))
const OrgChallenges = lazy(() => import('@/pages/org/OrgChallenges'))
const OrgScreenings = lazy(() => import('@/pages/org/OrgScreenings'))
const ScreeningsPage = lazy(() => import('@/pages/screening/ScreeningsPage'))
const MyScreeningsPage = lazy(() => import('@/pages/screening/MyScreeningsPage'))
const StaffScreenings = lazy(() => import('@/pages/staff/StaffScreenings'))
const StaffScreeningDay = lazy(() => import('@/pages/staff/StaffScreeningDay'))
const StaffProfessionals = lazy(() => import('@/pages/staff/StaffProfessionals'))
const StaffUsers = lazy(() => import('@/pages/staff/StaffUsers'))
const ProApplyPage = lazy(() => import('@/pages/professionals/ProApplyPage'))
const Care = lazy(() => import('@/pages/care/CarePage'))
const Professional = lazy(() => import('@/pages/care/ProfessionalPage'))
const Appointment = lazy(() => import('@/pages/care/AppointmentPage'))
const Appointments = lazy(() => import('@/pages/care/AppointmentsPage'))
const CarePlans = lazy(() => import('@/pages/care/CarePlansPage'))
const Room = lazy(() => import('@/pages/care/RoomPage'))
const Community = lazy(() => import('@/pages/community/CommunityPage'))
const CommunityGroup = lazy(() => import('@/pages/community/GroupPage'))
const CommunityPost = lazy(() => import('@/pages/community/PostPage'))
const CommunityGuidelines = lazy(() => import('@/pages/community/GuidelinesPage'))
const Learn = lazy(() => import('@/pages/learn/LearnPage'))
const SearchPage = lazy(() => import('@/pages/search/SearchPage'))
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'))
const Article = lazy(() => import('@/pages/learn/ArticlePage'))
const Recipe = lazy(() => import('@/pages/learn/RecipePage'))
const Saved = lazy(() => import('@/pages/learn/SavedPage'))
const About = lazy(() => import('@/pages/About'))
const Contact = lazy(() => import('@/pages/Contact'))
const Faq = lazy(() => import('@/pages/Faq'))
const Partners = lazy(() => import('@/pages/Partners'))
const Terms = lazy(() => import('@/pages/Terms'))
const Privacy = lazy(() => import('@/pages/Privacy'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const SignIn = lazy(() => import('@/pages/auth/SignIn'))
const SignUp = lazy(() => import('@/pages/auth/SignUp'))
const Verify = lazy(() => import('@/pages/auth/Verify'))
const Onboarding = lazy(() => import('@/pages/auth/Onboarding'))
const HealthCheckIntro = lazy(() => import('@/pages/healthCheck/HealthCheckIntro'))
const HealthCheckSection = lazy(() => import('@/pages/healthCheck/HealthCheckSection'))
const HealthCheckCalculating = lazy(() => import('@/pages/healthCheck/HealthCheckCalculating'))
const HealthCheckResults = lazy(() => import('@/pages/healthCheck/HealthCheckResults'))
const HealthCheckSafety = lazy(() => import('@/pages/healthCheck/HealthCheckSafety'))

/** Every page in the app. Shared by the real app and the preview build. */
export const routes = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      // The member's "My" sections (My Care, My Food, My Community, My Learning and
      // My Profile are the existing /care, /shop, /community, /learn and /account)
      {
        path: 'health',
        element: (
          <RequireAuth>
            <HealthHub />
          </RequireAuth>
        ),
      },
      {
        path: 'health/calculators',
        element: (
          <RequireAuth>
            <CalculatorsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'health/numbers',
        element: (
          <RequireAuth>
            <NumbersPage />
          </RequireAuth>
        ),
      },
      {
        path: 'health/goals',
        element: (
          <RequireAuth>
            <GoalsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'health/screenings',
        element: (
          <RequireAuth>
            <MyScreeningsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'health/records',
        element: (
          <RequireAuth>
            <RecordsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'nutrition/assistant',
        element: (
          <RequireAuth>
            <AssistantPage />
          </RequireAuth>
        ),
      },
      {
        path: 'nutrition/diary',
        element: (
          <RequireAuth>
            <FoodDiaryPage />
          </RequireAuth>
        ),
      },
      {
        path: 'nutrition',
        element: (
          <RequireAuth>
            <NutritionHub />
          </RequireAuth>
        ),
      },
      {
        path: 'wellness',
        element: (
          <RequireAuth>
            <WellnessHub />
          </RequireAuth>
        ),
      },
      {
        path: 'progress',
        element: (
          <RequireAuth>
            <ProgressPage />
          </RequireAuth>
        ),
      },
      {
        path: 'wallet',
        element: (
          <RequireAuth>
            <WalletPage />
          </RequireAuth>
        ),
      },
      { path: 'plan', element: <Plan /> },
      { path: 'scan', element: <Scan /> },
      {
        path: 'check-in',
        element: (
          <RequireAuth>
            <CheckIn />
          </RequireAuth>
        ),
      },
      {
        path: 'family',
        element: (
          <RequireAuth>
            <Family />
          </RequireAuth>
        ),
      },
      {
        path: 'family/people/:memberId',
        element: (
          <RequireAuth>
            <FamilyPerson />
          </RequireAuth>
        ),
      },
      {
        path: 'family/join/:code',
        element: (
          <RequireAuth>
            <FamilyJoin />
          </RequireAuth>
        ),
      },
      {
        path: 'challenges/water',
        element: (
          <RequireAuth>
            <WaterChallenge />
          </RequireAuth>
        ),
      },
      { path: 'shuttle-meds', element: <ShuttleMeds /> },
      { path: 'shop', element: <Shop /> },
      { path: 'shop/:productId', element: <Product /> },
      { path: 'basket', element: <Basket /> },
      {
        path: 'checkout',
        element: (
          <RequireAuth>
            <Checkout />
          </RequireAuth>
        ),
      },
      {
        path: 'orders',
        element: (
          <RequireAuth>
            <Orders />
          </RequireAuth>
        ),
      },
      {
        path: 'account',
        element: (
          <RequireAuth>
            <Account />
          </RequireAuth>
        ),
      },
      {
        path: 'account/:section',
        element: (
          <RequireAuth>
            <Account />
          </RequireAuth>
        ),
      },
      {
        path: 'orders/:orderId',
        element: (
          <RequireAuth>
            <Order />
          </RequireAuth>
        ),
      },
      { path: 'care', element: <Care /> },
      {
        path: 'care/plans',
        element: (
          <RequireAuth>
            <CarePlans />
          </RequireAuth>
        ),
      },
      {
        path: 'care/appointments',
        element: (
          <RequireAuth>
            <Appointments />
          </RequireAuth>
        ),
      },
      {
        path: 'care/appointments/:appointmentId/room',
        element: (
          <RequireAuth>
            <Room />
          </RequireAuth>
        ),
      },
      {
        path: 'care/appointments/:appointmentId',
        element: (
          <RequireAuth>
            <Appointment />
          </RequireAuth>
        ),
      },
      { path: 'care/:professionalId', element: <Professional /> },
      { path: 'community', element: <Community /> },
      { path: 'community/guidelines', element: <CommunityGuidelines /> },
      { path: 'community/groups/:groupId', element: <CommunityGroup /> },
      { path: 'community/posts/:postId', element: <CommunityPost /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'screenings', element: <ScreeningsPage /> },
      {
        path: 'professionals/apply',
        element: (
          <RequireAuth>
            <ProApplyPage />
          </RequireAuth>
        ),
      },
      {
        path: 'notifications',
        element: (
          <RequireAuth>
            <NotificationsPage />
          </RequireAuth>
        ),
      },
      { path: 'learn', element: <Learn /> },
      { path: 'learn/saved', element: <Saved /> },
      { path: 'learn/recipes/:recipeId', element: <Recipe /> },
      { path: 'learn/:slug', element: <Article /> },
      { path: 'about', element: <About /> },
      { path: 'contact', element: <Contact /> },
      { path: 'faq', element: <Faq /> },
      { path: 'partners', element: <Partners /> },
      { path: 'terms', element: <Terms /> },
      { path: 'privacy', element: <Privacy /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    // Sign-in pages: their own full-screen layout, no site navigation
    element: <AuthShell />,
    errorElement: <RouteError />,
    children: [
      {
        path: 'sign-in',
        element: (
          <GuestOnly>
            <SignIn />
          </GuestOnly>
        ),
      },
      {
        path: 'join',
        element: (
          <GuestOnly>
            <SignUp />
          </GuestOnly>
        ),
      },
      { path: 'verify', element: <Verify /> },
      {
        path: 'onboarding',
        element: (
          <RequireAuth>
            <Onboarding />
          </RequireAuth>
        ),
      },
      // Sign-up now goes straight to the dashboard
      { path: 'welcome', element: <Navigate to="/" replace /> },
      {
        // Staff console: sign-in required here, staff role checked inside StaffLayout
        path: 'staff',
        element: (
          <RequireAuth>
            <StaffLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <StaffOverview /> },
          { path: 'orders', element: <StaffOrders /> },
          { path: 'appointments', element: <StaffAppointments /> },
          { path: 'moderation', element: <StaffModeration /> },
          { path: 'content', element: <StaffContent /> },
          { path: 'activity', element: <StaffActivity /> },
          { path: 'waitlist', element: <StaffWaitlist /> },
          { path: 'catalogue', element: <StaffCatalogue /> },
          { path: 'recipes', element: <StaffRecipes /> },
          { path: 'team', element: <StaffTeam /> },
          { path: 'pitch', element: <StaffPitch /> },
          { path: 'organisations', element: <StaffOrganisations /> },
          { path: 'screenings', element: <StaffScreenings /> },
          { path: 'screenings/:eventId', element: <StaffScreeningDay /> },
          { path: 'professionals', element: <StaffProfessionals /> },
          { path: 'users', element: <StaffUsers /> },
        ],
      },
      {
        // Professionals' portal: sign-in required here, professional role checked inside ProLayout
        path: 'pro',
        element: (
          <RequireAuth>
            <ProLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <ProSchedule /> },
          { path: 'consultations/:appointmentId', element: <ProConsultation /> },
          { path: 'consultations/:appointmentId/room', element: <ProRoom /> },
          { path: 'clients', element: <ProClients /> },
          { path: 'clients/:userId', element: <ProClient /> },
          { path: 'earnings', element: <ProEarnings /> },
          { path: 'availability', element: <ProAvailability /> },
        ],
      },
      {
        // Organisation portal: anonymised totals only; admin role checked inside OrgLayout
        path: 'org',
        element: (
          <RequireAuth>
            <OrgLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <OrgOverview /> },
          { path: 'invite', element: <OrgInvite /> },
          { path: 'challenges', element: <OrgChallenges /> },
          { path: 'screenings', element: <OrgScreenings /> },
        ],
      },
      {
        // Health check: answers are shared across these pages and saved as a draft
        path: 'health-check',
        element: (
          <RequireAuth>
            <HealthCheckProvider />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <HealthCheckIntro /> },
          { path: 'calculating', element: <HealthCheckCalculating /> },
          { path: 'results', element: <HealthCheckResults /> },
          { path: 'safety', element: <HealthCheckSafety /> },
          { path: ':sectionId', element: <HealthCheckSection /> },
        ],
      },
    ],
  },
]
