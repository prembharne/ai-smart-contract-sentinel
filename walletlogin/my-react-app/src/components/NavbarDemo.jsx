"use client";
import {
  Navbar,
  NavBody,
  NavItems,
  MobileNav,
  NavbarLogo,
  NavbarButton,
  MobileNavHeader,
  MobileNavToggle,
  MobileNavMenu,
} from "@/components/ui/resizable-navbar";
import { useState } from "react";
import { useAppKit } from '@reown/appkit/react';
import { Link } from 'react-router-dom';

export default function NavbarDemo() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { open } = useAppKit();

  const handleLogin = () => {
    open();
  };

  return (
    <Navbar>
      {/* Desktop Navigation */}
      <NavBody>
        <NavbarLogo />
        <div className="flex-1" /> {/* Spacer */}
        <div className="flex items-center gap-4">
          <Link to="/docs" className="flex">
            <NavbarButton variant="secondary">
              Docs
            </NavbarButton>
          </Link>
          <NavbarButton variant="primary" onClick={handleLogin}>
            Getting Started
          </NavbarButton>
        </div>
      </NavBody>

      {/* Mobile Navigation */}
      <MobileNav>
        <MobileNavHeader>
          <NavbarLogo />
          <MobileNavToggle
            isOpen={isMobileMenuOpen}
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          />
        </MobileNavHeader>

        <MobileNavMenu
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
        >
          <div className="flex w-full flex-col gap-4">
            <Link to="/docs" className="w-full" onClick={() => setIsMobileMenuOpen(false)}>
              <NavbarButton
                variant="primary"
                className="w-full"
              >
                Docs
              </NavbarButton>
            </Link>
            <NavbarButton
              onClick={() => {
                handleLogin();
                setIsMobileMenuOpen(false);
              }}
              variant="primary"
              className="w-full"
            >
              Getting Started
            </NavbarButton>
          </div>
        </MobileNavMenu>
      </MobileNav>
    </Navbar>
  );
}
