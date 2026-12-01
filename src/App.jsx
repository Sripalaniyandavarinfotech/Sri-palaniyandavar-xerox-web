import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import WhyUs from "./components/WhyUs";
import Services from "./components/Services";
import DocsTeaser from "./components/DocsTeaser";
import Steps from "./components/Steps";
import About from "./components/About";
import Gallery from "./components/Gallery";
import Contact from "./components/Contact";
import Review from "./components/Review";
import Enquiry from "./components/Enquiry";
import Footer from "./components/Footer";
import FloatingButtons from "./components/FloatingButtons";

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <WhyUs />
        <Services />
        <DocsTeaser />
        <Steps />
        <About />
        <Gallery />
        <Contact />
        <Review />
        <Enquiry />
      </main>
      <Footer />
      <FloatingButtons />
    </>
  );
}
