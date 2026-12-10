import { Linkedin, Mail, Instagram, Phone, MapPin, ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { openCalendly } from '@/utils/calendly';

const Footer = () => {
  const { t, language } = useLanguage();
  const year = new Date().getFullYear();
  const iproupUrl = "https://www.iproup.com/startups/71259-startup-saltena-digitaliza-entregas-de-elementos-de-seguridad-y-se-expande-por-el-mundo";
  const infopymesUrl = "https://infopymes.info/2026/11/ifsinrem-seguridad-laboral-pymes/";

  return (
    <footer className="bg-[#050807] text-slate-400 font-sans border-t border-emerald-950/40 py-16">
      <div className="container mx-auto px-4 sm:px-8 max-w-6xl">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start justify-between">
          
          {/* Left Column: Brand, Description, Contact Details */}
          <div className="md:col-span-6 space-y-6 max-w-md">
            
            {/* Logo & Name */}
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl overflow-hidden shadow-md border border-emerald-500/30 flex items-center justify-center bg-slate-950">
                <img src="/logo.png" alt="IfsinRem Logo" className="h-full w-full object-cover rounded-xl" />
              </div>
              <span className="text-2xl font-bold text-white tracking-tight">
                ifsin<span className="text-[#7cc7a1] font-extrabold">rem</span>
              </span>
            </div>

            {/* Description */}
            <p className="text-sm text-slate-400 leading-relaxed font-normal">
              {t('footer.description')}
            </p>

            {/* Contact Details List (Email, Phone, Location with Icons) */}
            <div className="space-y-3 pt-2 text-sm">
              <div>
                <a
                  href="mailto:contacto@ifsinrem.site"
                  className="font-bold text-white hover:text-emerald-400 transition-colors"
                >
                  contacto@ifsinrem.site
                </a>
              </div>

              <div className="flex items-center gap-2 text-slate-300 font-medium">
                <Phone size={16} className="text-slate-400 shrink-0" />
                <a href="tel:+5493874681205" className="hover:text-emerald-400 transition-colors">
                  +54 9 387 468-1205
                </a>
              </div>

              <div className="flex items-center gap-2 text-slate-300 font-medium">
                <MapPin size={16} className="text-slate-400 shrink-0" />
                <span>General Güemes, Salta, Argentina 🇦🇷</span>
              </div>
            </div>

          </div>

          {/* Center Column: Quick Navigation Links */}
          <div className="md:col-span-3 space-y-3 text-sm">
            <h4 className="font-heading font-bold text-white text-xs uppercase tracking-wider">
              {t('footer.quickLinks')}
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link to="/nosotros" className="hover:text-emerald-400 transition-colors">
                  {language === 'en' ? 'About Us & Our Story' : 'Sobre Nosotros & Historia'}
                </Link>
              </li>
              <li>
                <a
                  href={iproupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-400 transition-colors inline-flex items-center gap-1 text-slate-300"
                >
                  <span>{language === 'en' ? 'iProUP Press Article' : 'Nota en iProUP'}</span>
                  <ExternalLink size={12} className="text-slate-500" />
                </a>
              </li>
              <li>
                <a
                  href={infopymesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-400 transition-colors inline-flex items-center gap-1 text-slate-300"
                >
                  <span>{language === 'en' ? 'InfoPymes Article' : 'Nota en InfoPymes'}</span>
                  <ExternalLink size={12} className="text-slate-500" />
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCalendly}
                  className="hover:text-emerald-400 transition-colors"
                >
                  {language === 'en' ? 'Schedule a Demo' : 'Agendar Demostración'}
                </button>
              </li>
              <li>
                <Link to="/seguridad" className="hover:text-emerald-400 transition-colors">
                  {language === 'en' ? 'Privacy & Security' : 'Privacidad & Seguridad'}
                </Link>
              </li>
            </ul>
          </div>

          {/* Right Column: Social Icons */}
          <div className="md:col-span-3 flex md:justify-end items-start">
            <div className="flex items-center gap-5 pt-2 md:pt-0">
              {[
                { icon: Instagram, href: 'https://www.instagram.com/ifsinrem/', label: 'Instagram' },
                { icon: Linkedin, href: 'https://www.linkedin.com/company/ifsint/', label: 'LinkedIn' },
                { icon: Mail, href: 'mailto:contacto@ifsinrem.site', label: 'Email' },
              ].map((s) => (
                <motion.a
                  key={s.label}
                  href={s.href}
                  target={s.href.startsWith('http') ? '_blank' : undefined}
                  rel={s.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  aria-label={s.label}
                  whileHover={{ scale: 1.15, y: -2 }}
                  className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <s.icon size={20} />
                </motion.a>
              ))}
            </div>
          </div>

        </div>

        {/* Bottom copyright line */}
        <div className="border-t border-slate-900 mt-14 pt-8 text-xs text-slate-600 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© {year} IfsinRem Technologies. {t('footer.copyright')}</p>
          <div className="flex items-center gap-4">
            <Link to="/nosotros" className="hover:text-slate-400 transition-colors">
              {language === 'en' ? 'About Us' : 'Nosotros'}
            </Link>
            <span>·</span>
            <Link to="/seguridad" className="hover:text-slate-400 transition-colors">
              {language === 'en' ? 'Privacy & Security' : 'Privacidad & Seguridad'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
