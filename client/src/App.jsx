import { Routes, Route, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import AnnouncementBar from './components/AnnouncementBar.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import CookieBanner from './components/CookieBanner.jsx';
import OfferModal from './components/OfferModal.jsx';
import WhatsAppButton from './components/WhatsAppButton.jsx';
import { useCurrency } from './components/CurrencyContext.jsx';

// Keep Home eager for fastest LCP/FCP; code-split secondary routes
import Home from './pages/Home.jsx';

const Collection = lazy(() => import('./pages/Collection.jsx'));
const Product = lazy(() => import('./pages/Product.jsx'));
const Cart = lazy(() => import('./pages/Cart.jsx'));
const Checkout = lazy(() => import('./pages/Checkout.jsx'));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation.jsx'));
const Wishlist = lazy(() => import('./pages/Wishlist.jsx'));
const ImportProducts = lazy(() => import('./pages/ImportProducts.jsx'));
const Search = lazy(() => import('./pages/Search.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'));
const Contact = lazy(() => import('./pages/Contact.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const Faq = lazy(() => import('./pages/Faq.jsx'));
const Wholesale = lazy(() => import('./pages/Wholesale.jsx'));
const Offers = lazy(() => import('./pages/Offers.jsx'));
const StaticPage = lazy(() => import('./pages/StaticPage.jsx'));
const Blog = lazy(() => import('./pages/Blog.jsx'));
const Stores = lazy(() => import('./pages/Stores.jsx'));

export default function App() {
  const { pathname } = useLocation();
  const { currency } = useCurrency();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <AnnouncementBar />
      <Header />
      <OfferModal />
      <main id="main">
        <Suspense fallback={<div className="container center page-loader">Loading…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/collections/:handle" element={<Collection key={pathname} />} />
            <Route path="/collections" element={<Collection key={pathname} />} />
            <Route path="/products/:handle" element={<Product key={pathname} />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/order-confirmation/:id" element={<OrderConfirmation key={pathname} />} />
            <Route path="/order-confirmation" element={<OrderConfirmation key={pathname} />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/import" element={<ImportProducts />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/:tab" element={<AdminDashboard />} />
            <Route path="/search" element={<Search />} />
            <Route path="/account" element={<Account />} />
            <Route path="/account/:tab" element={<Account />} />
            <Route path="/track-order" element={<Account forcedTab="track-order" />} />

            {/* Dedicated Informational Pages */}
            <Route path="/pages/contact" element={<Contact />} />
            <Route path="/pages/contact-us" element={<Contact />} />
            <Route path="/pages/locations" element={<Stores />} />
            <Route path="/tools/locations" element={<Stores />} />
            <Route path="/pages/about-us" element={<About />} />
            <Route path="/pages/faqs" element={<Faq />} />
            <Route path="/pages/wholesale" element={<Wholesale />} />
            <Route path="/pages/dxb-wholesale" element={<Wholesale />} />
            <Route path="/pages/perfume-offers" element={<Offers />} />

            {/* Dynamic Page & Policy Catchers */}
            <Route path="/pages/:slug" element={<StaticPage key={pathname} kind="pages" />} />
            <Route path="/policies/:slug" element={<StaticPage key={pathname} kind="policies" />} />
            <Route path="/blogs/fragrance-insights" element={<Blog />} />

            {/* 404 Page */}
            <Route path="*" element={<StaticPage key={pathname} kind="404" />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <WhatsAppButton />
      <CookieBanner />
    </>
  );
}
