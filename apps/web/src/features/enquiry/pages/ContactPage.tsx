import { useEffect } from 'react';
import { MapPin, Phone, Mail, Instagram, Twitter, Linkedin, Facebook } from 'lucide-react';
import { Footer, Navigation } from '@/shared/site';
import { FadeIn } from '@cabmora/ui';
import { SendInquiryForm } from '@/shared/enquiry';

export default function ContactPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="bg-canvas text-ink overflow-x-hidden min-h-screen">
      <Navigation theme="light" />

      <main className="pt-[140px] pb-32">
        <section className="max-w-[1440px] mx-auto px-6 lg:px-14">
          <FadeIn>
            <div className="text-center mb-16 lg:mb-24">
              <div className="flex items-center justify-center gap-4 mb-6">
                <div className="w-8 h-px bg-gold" />
                <span className="text-[12.5px] tracking-[0.26em] uppercase text-gold font-medium">
                  Contact Us
                </span>
                <div className="w-8 h-px bg-gold" />
              </div>
              <h1 className="font-serif text-[clamp(40px,5vw,72px)] text-ink font-normal leading-[1.1] mb-8">
                Let's create something
                <br />
                beautiful together.
              </h1>
              <p className="text-ink/60 text-[16px] leading-[1.6] max-w-2xl mx-auto">
                Whether you're planning a wedding in Tuscany, an editorial in Paris, or a corporate
                event in London, we would love to hear from you.
              </p>
            </div>
          </FadeIn>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 lg:gap-24">
            {/* Left Column: Form */}
            <div className="lg:col-span-7">
              <FadeIn delay={100}>
                <SendInquiryForm tone="light" />
              </FadeIn>
            </div>

            {/* Right Column: Info & Map */}
            <div className="lg:col-span-5 flex flex-col">
              <FadeIn delay={200} className="h-full">
                <div className="bg-ink text-canvas p-8 lg:p-12 h-full flex flex-col">
                  <h3 className="font-serif text-[28px] mb-10">Our Office (Cabmora)</h3>

                  <div className="space-y-8 flex-grow">
                    <div className="flex items-start gap-4">
                      <MapPin size={20} className="text-gold flex-shrink-0 mt-1" />
                      <div>
                        <div className="text-[12px] tracking-[0.18em] uppercase text-gold font-semibold mb-2">
                          Visit Us
                        </div>
                        <p className="text-canvas/70 leading-[1.6] text-[17px]">
                          Bartle House, Oxford Court
                          <br />
                          Manchester, M2 3WQ
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-4">
                      <Mail size={20} className="text-gold flex-shrink-0 mt-1" />
                      <div>
                        <div className="text-[12px] tracking-[0.18em] uppercase text-gold font-semibold mb-2">
                          Email Us
                        </div>
                        <a
                          href="mailto:hello@cabmoramedia.com"
                          className="text-canvas/70 hover:text-canvas transition-colors duration-300 text-[17px]"
                        >
                          hello@cabmoramedia.com
                        </a>
                      </div>
                    </div>

                    <div className="flex items-start gap-4">
                      <Phone size={20} className="text-gold flex-shrink-0 mt-1" />
                      <div>
                        <div className="text-[12px] tracking-[0.18em] uppercase text-gold font-semibold mb-2">
                          Call Us
                        </div>
                        <a
                          href="tel:+447780105876"
                          className="text-canvas/70 hover:text-canvas transition-colors duration-300 text-[17px]"
                        >
                          +44 77 8010 5876
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="pt-10 mt-10 border-t border-canvas/10">
                    <div className="text-[12px] tracking-[0.18em] uppercase text-gold font-semibold mb-6">
                      Follow Our Work
                    </div>
                    <div className="flex items-center gap-5 text-canvas/60">
                      <a
                        href="/"
                        className="hover:text-gold transition-colors duration-300"
                        aria-label="Instagram"
                      >
                        <Instagram size={20} />
                      </a>
                      <a
                        href="/"
                        className="hover:text-gold transition-colors duration-300"
                        aria-label="Facebook"
                      >
                        <Facebook size={20} />
                      </a>
                      <a
                        href="/"
                        className="hover:text-gold transition-colors duration-300"
                        aria-label="Twitter"
                      >
                        <Twitter size={20} />
                      </a>
                      <a
                        href="/"
                        className="hover:text-gold transition-colors duration-300"
                        aria-label="LinkedIn"
                      >
                        <Linkedin size={20} />
                      </a>
                    </div>
                  </div>
                </div>
              </FadeIn>
            </div>
          </div>
        </section>

        {/* Map Section */}
        <section className="mt-24 max-w-[1440px] mx-auto px-6 lg:px-14">
          <FadeIn delay={300}>
            <div className="w-full aspect-[21/9] min-h-[400px] bg-mist relative overflow-hidden grayscale contrast-125 opacity-90">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2482.6820689977054!2d-0.15934662300062778!3d51.51897287181657!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x48761ace198f3ef3%3A0x633e2dd75a96fec0!2sBaker%20St%2C%20London%2C%20UK!5e0!3m2!1sen!2sus!4v1700000000000!5m2!1sen!2sus"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={false}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="absolute inset-0"
              />
            </div>
          </FadeIn>
        </section>
      </main>

      <Footer />
    </div>
  );
}
