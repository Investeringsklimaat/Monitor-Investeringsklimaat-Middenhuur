// i18n.js - Internationalization system

const translations = {
  en: {
    // Main UI
    'Main analysis': 'Monitor',
    'Customize DCF': 'DCF',
    'DCF': 'DCF',
    'Full investment plan': 'Full investment plan',
    'Quick DCF adjustment': 'Quick DCF adjustment',
    'Open full investment plan': 'Full investment plan \u2192',
    'Average': 'Average',
    // The page's title block, the main block and the box view's note
    'Page title': 'Mid-Market Rental Investment Climate Monitor',
    'Page subtitle': 'The monitor compares the expected return on an investment in Dutch mid-market rental housing with the return investors require, for every year since 2010. When the expected return is higher, the investment climate is favourable on average.',
    'Compare investor types': 'Compare investor types (Data) \u2192',
    'Box note': 'The boxes show the minimum, first quartile, median, third quartile and maximum of the illustrated returns; these are not actual data. The orange line is the CAPM Norm.',
    'Average note': '* Average of the institutional, private and corporate investor types; a weighted average will follow.',
    // The curve editor's head
    'Adjust the inputs': 'Adjust the inputs',
    'Editor hint': 'Drag a point or type a value below. Double-click a point to reset it.',
    'Private': 'Private',
    'Institutional': 'Institutional',
    'Social': 'Social',
    'Corporate': 'Corporate',
    'New construction': 'New construction',
    'VAT on purchase': 'VAT on purchase',
    'Mortgage rate': 'Mortgage rate',
    'Average monthly rent': 'Average monthly rent',
    'Basic inflation': 'Inflation',
    'CPI growth': 'CPI growth',
    'Property price': 'Property price',
    'Property price growth (YoY)': 'Property price growth (YoY)',
    'Property price growth (10Y)': 'Property price growth (10Y)',
    'Return': 'Return',
    'Year': 'Year',
    'Op Cost': 'Op Cost',
    'Period': 'Period',
    'Rent: CPB+': 'Rent: CPB+',
    'LT Inflation': 'LT Inflation',
    'Liq premium': 'Liq premium',
    
    // Additional common terms
    'LTV': 'LTV',
    'Beta': 'Beta',
    'CAPM Norm': 'CAPM Norm',
    'Transfer Tax': 'Transfer Tax',
    'Transfer tax': 'Transfer tax',
    // Investor-type tax regimes
    'Corporate tax': 'Corporate tax',
    'VAT': 'VAT',
    'Box 3': 'Box 3',
    'at LTV': 'at LTV',
    'No investor type selected': 'No investor type selected',
    'Mortgage Spread': 'Mortgage Spread',
    'Use CPB-based Growth': 'Use CPB-based Growth',
    'Risk-free rate follows the mortgage rate': 'Risk-free rate follows the mortgage rate',
    'Apply Changes': 'Apply changes',
    'Reset to Default': 'Reset to default',
    'Close': 'Close',
    'IRR Analysis': 'IRR Analysis',
    'Cloud note': "The blue line is the Monitor's estimate from current data and the model; returns of individual investors vary around it. The dots illustrate this variation and are not actual data.",
    'Demo mode': 'Explanations',
    'Expected IRR Parameters': 'Expected IRR Parameters',
    'CAPM Norm Parameters': 'CAPM Norm Parameters',
    'Reset This Parameter': 'Reset this parameter',
    'Customize DCF Parameters': 'DCF',
    // Chart legend / tooltip labels (kept English internally, displayed via i18n)
    'Expected IRR': 'Expected IRR',
    'Reference IRR': 'Reference IRR',
    'IRR with customized DCF': 'IRR with customized DCF',
    'CAPM norm with customized DCF': 'CAPM norm with customized DCF',
    'Plan': 'Plan',
    'IRR Distribution': 'IRR Distribution',
    'Median': 'Median',
    'IRR above CAPM norm': 'IRR above CAPM norm',
    'IRR below CAPM norm': 'IRR below CAPM norm',
    // Page chrome
    'Property Investment Analysis': 'Property Investment Analysis',
    'Line Chart': 'Line chart',
    'Box Plot': 'Box plot',
    'Added to base mortgage rate': 'Added to base mortgage rate',
    // Tooltip / hint strings
    'Sensitivity:': 'Sensitivity:',
    'for 1% increase': 'for 1% increase',
    'for +1 year': 'for +1 year',
    'Rent growth = CPB + spread': 'Rent growth = CPB + spread',
    'For years beyond 2026': 'For years beyond 2026',
    'If checked: Rent & Exit use CPB inflation; If unchecked: Use historical Rent Growth & Property Price Growth': 'If checked: Rent & Exit use CPB inflation; If unchecked: Use historical Rent Growth & Property Price Growth',
    // Data tab
    'Data': 'Data',
    'Data version': 'Data version',
    'Download Excel': 'Download Excel',
    'Versions': 'Versions',
    'Show all': 'Show all',
    'Values per year': 'Values per year',
    'Changes': 'Changes',
    'changes': 'changes',
    'and': 'and',
    'more years': 'more years',
    'added': 'added',
    'No effect on the IRR': 'No effect on the IRR',
    'Series': 'Series',
    'Unit': 'Unit',
    'Source': 'Source',
    'Date': 'Date',
    'Version': 'Version',
    'Old': 'Old',
    'New': 'New',
    'Note': 'Note',
    'Last change': 'Last change',
    'New value': 'New value',
    'Save': 'Save',
    'Cancel': 'Cancel',
    'actual': 'actual',
    'forecast': 'forecast',
    'estimate': 'estimate',
    'assumption': 'assumption',
    'changed in the selected version': 'changed in the selected version',
    'Choices': 'Data source selection',
    'Data source selection': 'Data source selection',
    'Investor types': 'Investor types',
    'Back to top': 'Back to top',
    'CAPM norm': 'CAPM norm',
    'Changed in': 'Changed in',
    'Only rows that differ': 'Only rows that differ',
    'Input': 'Input',
    'vs': 'vs',
    'yrs': 'yrs',
    'Back to defaults': 'Back to defaults',
    'default': 'default',
    'norm': 'norm',
    'set by a choice above': 'set by a choice above',
    'Disclaimer': 'Interactive analysis tool: estimates based on public data and a model. Not investment advice, and no policy recommendation or policy preference.',
    'credits': '© 2026 Prof. Dr. Dirk Brounen, Dr. Xudong Sun (Maastricht University) and Prof. Dr. Arno van der Vlist (University of Groningen/Amsterdam School of Real Estate) · Data: CBS, DNB, ECB, CPB, Belastingdienst',
    'Source code (open source)': 'Source code (open source)',
    'Open source': 'Open source',
    'Source code on': 'Source code on',
    'Reset to default': 'Reset to default',
    // The switch for the hints in the header, with its state
    'Demo on': 'Explanations: On',
    'Demo off': 'Explanations: Off',
    // What the two switches in the DCF panel use, on and off
    'CPB growth on': 'On: rent and exit value follow inflation (CPB).',
    'CPB growth off': 'Off: uses the average rent increase (CBS) and the price change of existing homes (CBS), 1 and 10 years, of the purchase year.',
    'Rf follows on': 'On: the risk-free rate moves with a change to the mortgage rate.',
    'Rf follows off': 'Off: uses the published risk-free rate (DNB).'
  },
  nl: {
    // Main UI
    'Main analysis': 'Monitor',
    'Customize DCF': 'DCF',
    'DCF': 'DCF',
    'Full investment plan': 'Volledig investeringsplan',
    'Quick DCF adjustment': 'DCF snel aanpassen',
    'Open full investment plan': 'Volledig investeringsplan \u2192',
    'Average': 'Gemiddeld',
    // The page's title block, the main block and the box view's note
    'Page title': 'Monitor Investeringsklimaat Middenhuur',
    'Page subtitle': 'De monitor vergelijkt jaarlijks het verwachte rendement op een investering in middenhuurwoningen met het rendement dat investeerders vereisen. Is het verwachte rendement hoger, dan is het investeringsklimaat gemiddeld gezien gunstig.',
    'Compare investor types': 'Vergelijk beleggerstypen (Data) \u2192',
    'Box note': 'De boxen tonen minimum, eerste kwartiel, mediaan, derde kwartiel en maximum van de geïllustreerde rendementen; dit zijn geen werkelijke data. De oranje lijn is de CAPM Norm.',
    'Average note': '* Gemiddelde van de beleggerstypen Institutioneel, Particulier en Bedrijfsmatig; een gewogen gemiddelde volgt.',
    // The curve editor's head
    'Adjust the inputs': 'Gegevens aanpassen',
    'Editor hint': 'Sleep een punt of typ hieronder een waarde. Dubbelklik op een punt om het te herstellen.',
    'Private': 'Particulier',
    'Institutional': 'Institutioneel',
    'Social': 'Sociaal',
    'Corporate': 'Bedrijfsmatig',
    'New construction': 'Nieuwbouw',
    'VAT on purchase': 'Btw bij aankoop',
    'Mortgage rate': 'Hypotheekrente',
    'Average monthly rent': 'Maandhuur',
    'Basic inflation': 'Inflatie',
    'CPI growth': 'Inflatie (CPI)',
    'Property price': 'Transactieprijs',
    'Property price growth (YoY)': 'Prijsstijgingen Leegwaarde',
    'Property price growth (10Y)': 'Gemiddelde Jaarlijkse Prijsstijging (10 Jaar)',
    'Return': 'Rendement',
    'Year': 'Jaar',
    'Op Cost': 'Op Kosten',
    'Period': 'Periode',
    'Rent: CPB+': 'Huuropslag Inflatie+',
    'LT Inflation': 'Lange Termijn Inflatie (CPB)',
    'Liq premium': 'Liq Premie',
    
    // Additional common terms
    'LTV': 'LTV',
    'Beta': 'Beta',
    'CAPM Norm': 'CAPM Norm',
    'Transfer Tax': 'Overdrachtsbelasting',
    'Transfer tax': 'Overdrachtsbelasting',
    // Investor-type tax regimes
    'Corporate tax': 'Vennootschapsbelasting',
    'VAT': 'BTW',
    'Box 3': 'Box 3',
    'at LTV': 'bij LTV',
    'No investor type selected': 'Geen beleggerstype geselecteerd',
    'Mortgage Spread': 'Mortgage Spread',
    'Use CPB-based Growth': 'Gebruik CPB-gebaseerde Groei',
    'Risk-free rate follows the mortgage rate': 'Risicovrije rente volgt de hypotheekrente',
    'Apply Changes': 'Wijzigingen toepassen',
    'Reset to Default': 'Standaard herstellen',
    'Close': 'Sluiten',
    'IRR Analysis': 'IRR analyse',
    'Cloud note': 'De blauwe lijn is de schatting van de Monitor op basis van actuele data en het model; het rendement van individuele beleggers varieert daaromheen. De stippen illustreren deze spreiding en zijn geen werkelijke data.',
    'Demo mode': 'Uitleg',
    'Expected IRR Parameters': 'Verwachte IRR Parameters',
    'CAPM Norm Parameters': 'CAPM Norm',
    'Reset This Parameter': 'Deze parameter herstellen',
    'Customize DCF Parameters': 'DCF',
    // Chart legend / tooltip labels
    'Expected IRR': 'IRR verwachting',
    'Reference IRR': 'Referentie IRR',
    'IRR with customized DCF': 'IRR met aangepaste DCF',
    'CAPM norm with customized DCF': 'CAPM-norm met aangepaste DCF',
    'Plan': 'Plan',
    'IRR Distribution': 'IRR Verdeling',
    'Median': 'Mediaan',
    'IRR above CAPM norm': 'IRR boven CAPM norm',
    'IRR below CAPM norm': 'IRR onder CAPM norm',
    // Page chrome
    'Property Investment Analysis': 'Vastgoedbeleggingen Analyse',
    'Line Chart': 'Lijngrafiek',
    'Box Plot': 'Boxplot',
    'Added to base mortgage rate': 'Toegevoegd aan basis hypotheekrente',
    // Tooltip / hint strings
    'Sensitivity:': 'Gevoeligheid:',
    'for 1% increase': 'voor 1% stijging',
    'for +1 year': 'voor +1 jaar',
    'Rent growth = CPB + spread': 'Huurgroei = CPB + opslag',
    'For years beyond 2026': 'Voor jaren na 2026',
    'If checked: Rent & Exit use CPB inflation; If unchecked: Use historical Rent Growth & Property Price Growth': 'Indien aangevinkt: Huur & Exit gebruiken CPB inflatie; Indien niet aangevinkt: Gebruik historische Huurgroei & Woningprijsgroei',
    // Data tab
    'Data': 'Data',
    'Data version': 'Dataversie',
    'Download Excel': 'Download Excel',
    'Versions': 'Versies',
    'Show all': 'Alles tonen',
    'Values per year': 'Waarden per jaar',
    'Changes': 'Wijzigingen',
    'changes': 'wijzigingen',
    'and': 'en',
    'more years': 'jaren meer',
    'added': 'toegevoegd',
    'No effect on the IRR': 'Geen effect op de IRR',
    'Series': 'Reeks',
    'Unit': 'Eenheid',
    'Source': 'Bron',
    'Date': 'Datum',
    'Version': 'Versie',
    'Old': 'Oud',
    'New': 'Nieuw',
    'Note': 'Toelichting',
    'Last change': 'Laatste wijziging',
    'New value': 'Nieuwe waarde',
    'Save': 'Opslaan',
    'Cancel': 'Annuleren',
    'actual': 'gerealiseerd',
    'forecast': 'prognose',
    'estimate': 'schatting',
    'assumption': 'aanname',
    'changed in the selected version': 'gewijzigd in de gekozen versie',
    'Choices': 'Keuze databron',
    'Data source selection': 'Keuze databron',
    'Investor types': 'Beleggerstypen',
    'Back to top': 'Naar boven',
    'CAPM norm': 'CAPM-norm',
    'Changed in': 'Gewijzigd in',
    'Only rows that differ': 'Alleen rijen die verschillen',
    'Input': 'Invoer',
    'vs': 't.o.v.',
    'yrs': 'jaar',
    'Back to defaults': 'Terug naar standaard',
    'default': 'standaard',
    'norm': 'norm',
    'set by a choice above': 'bepaald door een keuze hierboven',
    'Disclaimer': 'Interactief analyse-instrument: schattingen op basis van openbare data en een model. Geen beleggingsadvies, en geen beleidsadvies of beleidsvoorkeur.',
    'credits': '© 2026 prof. dr. Dirk Brounen, dr. Xudong Sun (Universiteit Maastricht) en prof. dr. Arno van der Vlist (Rijksuniversiteit Groningen/Amsterdam School of Real Estate) · Data: CBS, DNB, ECB, CPB, Belastingdienst',
    'Source code (open source)': 'Broncode (open source)',
    'Open source': 'Open source',
    'Source code on': 'Broncode op',
    'Reset to default': 'Standaard herstellen',
    'Demo on': 'Uitleg: Aan',
    'Demo off': 'Uitleg: Uit',
    'CPB growth on': 'Aan: huur en exitwaarde volgen de inflatie (CPB).',
    'CPB growth off': 'Uit: gebruikt de gemiddelde huurverhoging (CBS) en de prijsontwikkeling bestaande koopwoningen (CBS), 1 en 10 jaar, van het aankoopjaar.',
    'Rf follows on': 'Aan: de risicovrije rente beweegt mee met een wijziging van de hypotheekrente.',
    'Rf follows off': 'Uit: gebruikt de gepubliceerde risicovrije rente (DNB).'
  }
};

// The words of the modules that keep their own tables, each looked up there in
// that module's own way.

// investor-panel.js: the active investor type's settings panel
export const INVESTOR_PANEL_TEXT = {
  nl: {
    tag: 'Prototype',
    collapse: 'Inklappen',
    groupTaxes: 'Belastingen',
    groupDcf: 'DCF-instellingen',
    settings: 'Instellingen',
    showDetails: 'Details voorinstelling bekijken',
    hideDetails: 'Details verbergen',
    spreadShort: 'opslag',
    opCostShort: 'kosten',
    rentPremiumShort: 'huurpremie',
    source: 'Bron',
    irrLabel: 'IRR',
    expand: 'Uitklappen',
    edit: 'bewerk',

    institutional: 'Institutioneel',
    private: 'Particulier',
    social: 'Sociaal',
    foreign: 'Bedrijfsmatig',
    new_construction: 'Nieuwbouw',

    ltv: 'Loan-to-value',
    ltv_unit: '% van de aankoopprijs geleend',
    mortgage_spread: 'Renteopslag',
    mortgage_spread_unit: '% bovenop de basishypotheekrente',
    op_cost: 'Exploitatiekosten',
    op_cost_unit: '% van de huur in jaar 1',
    op_cost_suffix: 'van de huur',
    rent_premium: 'Huurpremie',
    rent_premium_unit: '% boven de gemiddelde huur',
    purchase_tax: 'Belasting bij aankoop',
    period: 'Houdperiode',
    period_unit: 'jaar',
    price_premium: 'Nieuwbouwopslag op de prijs',
    price_premium_unit: '% bovenop de huidige prijsbasis',

    transfer_tax: 'Overdrachtsbelasting',
    corporate_tax: 'Vennootschapsbelasting',
    vat_tax: 'Btw',
    box3: 'Box 3',
    box3_at_ltv: 'bij LTV',
    inYear: 'in',
    landlord_levy: 'Verhuurderheffing',

    exempt: 'Vrijgesteld',
    transfer: 'Overdrachtsbelasting',
    vat: 'Btw',
    exempt_long: 'vrijgesteld (0%)',
    transfer_long: 'overdrachtsbelasting zoals bij bestaande bouw (8% in 2026)',
    vat_long: 'btw over de aankoopprijs',
    reference: 'Referentie',
    sourced: 'bron',
    pp: 'pp',
    years: 'jaar',
    invalid: 'Geen geldig getal',
  },
  en: {
    tag: 'Prototype',
    collapse: 'Collapse',
    groupTaxes: 'Taxes',
    groupDcf: 'DCF settings',
    settings: 'Settings',
    showDetails: 'View preset details',
    hideDetails: 'Hide preset details',
    spreadShort: 'spread',
    opCostShort: 'costs',
    rentPremiumShort: 'rent premium',
    source: 'Source',
    irrLabel: 'IRR',
    expand: 'Expand',
    edit: 'edit',

    institutional: 'Institutional',
    private: 'Private',
    social: 'Social',
    foreign: 'Corporate',
    new_construction: 'New construction',

    ltv: 'Loan-to-value',
    ltv_unit: '% of the purchase price borrowed',
    mortgage_spread: 'Mortgage spread',
    mortgage_spread_unit: '% on top of the base mortgage rate',
    op_cost: 'Operating costs',
    op_cost_unit: '% of rent in year 1',
    op_cost_suffix: 'of rent',
    rent_premium: 'Rent premium',
    rent_premium_unit: '% above the average rent',
    purchase_tax: 'Tax on purchase',
    period: 'Holding period',
    period_unit: 'years',
    price_premium: 'New-build price premium',
    price_premium_unit: '% on top of the current price base',

    transfer_tax: 'Transfer tax',
    corporate_tax: 'Corporate tax',
    vat_tax: 'VAT',
    box3: 'Box 3',
    box3_at_ltv: 'at LTV',
    inYear: 'in',
    landlord_levy: 'Verhuurderheffing',

    exempt: 'Exempt',
    transfer: 'Transfer tax',
    vat: 'VAT',
    exempt_long: 'exempt (0%)',
    transfer_long: 'transfer tax as for existing homes (8% in 2026)',
    vat_long: 'VAT on the purchase price',
    reference: 'Reference',
    sourced: 'source',
    pp: 'pp',
    years: 'years',
    invalid: 'Not a valid number',
  },
};

// demo.js: the notes demo mode shows beside an element, by the name demo.js
// keeps each element under
export const DEMO_TEXT = {
  nl: {
    typeButton: 'Toont het rendement met de belastingen en huidige instellingen van elk type.',
    panelNumber: 'Klik op het getal of op bewerk om te typen. Enter of wegklikken past toe, Esc annuleert.',
    modalSlider: 'Sleep om in te stellen. De grafiek volgt na Wijzigingen toepassen.',
    modalCapm: 'Sleep om in te stellen. De CAPM-norm volgt na Wijzigingen toepassen.',
    modalValue: 'Typ een waarde en druk op Enter. Wijzigingen toepassen rekent opnieuw.',
    curveDrag: 'Sleep een punt omhoog of omlaag, of zijwaarts over meerdere jaren. Dubbelklik zet een punt terug.',
    curveNumber: 'De waarde van dat jaar. Typ en druk op Enter; Tab gaat naar het volgende jaar.',
    resetAll: 'Zet de instellingen en de jaarwijzigingen terug; het gekozen type blijft.',
    demoToggle: 'Zet deze notities uit; de keuze blijft bewaard.',
    pageTitle: 'Middenhuurwoningen zijn huurwoningen met een huurprijs tussen de sociale huur en de vrije sector.',
  },
  en: {
    typeButton: "Shows the return with each type's taxes and current settings.",
    panelNumber: 'Click the number or edit to type. Enter or clicking away applies, Esc cancels.',
    modalSlider: 'Drag to set. The chart follows after Apply changes.',
    modalCapm: 'Drag to set. The CAPM norm follows after Apply changes.',
    modalValue: 'Type a value and press Enter. Apply changes recalculates.',
    curveDrag: 'Drag a point up or down, or sideways across several years. Double-click undoes a point.',
    curveNumber: "That year's value. Type and press Enter; Tab goes to the next year.",
    resetAll: 'Resets the settings and the yearly edits; the chosen type stays.',
    demoToggle: 'Turns these notes off; the choice is kept.',
    pageTitle: 'Mid-market rental homes have rents between social housing and the free sector, where the starting rent has no cap.',
  },
};

class I18n {
  constructor() {
    // Default to Dutch
    this.currentLanguage = localStorage.getItem('language') || 'nl';
  }

  t(key) {
    return translations[this.currentLanguage][key] || key;
  }

  setLanguage(lang) {
    if (translations[lang]) {
      this.currentLanguage = lang;
      localStorage.setItem('language', lang);
      this.updateDOM();
    }
  }

  getCurrentLanguage() {
    return this.currentLanguage;
  }

  updateDOM() {
    // Update all elements with data-i18n attribute (text content / placeholder)
    document.querySelectorAll('[data-i18n]').forEach(element => {
      const key = element.getAttribute('data-i18n');
      const translation = this.t(key);

      // Update text content or placeholder
      if (element.tagName === 'INPUT' && element.placeholder) {
        element.placeholder = translation;
      } else {
        element.textContent = translation;
      }
    });

    // Update title= attribute (hover tooltips) for elements with data-i18n-title
    document.querySelectorAll('[data-i18n-title]').forEach(element => {
      element.setAttribute('title', this.t(element.getAttribute('data-i18n-title')));
    });

    // Update page title if needed
    const titleElement = document.querySelector('title[data-i18n]');
    if (titleElement) {
      titleElement.textContent = this.t(titleElement.getAttribute('data-i18n'));
    }

    // Trigger custom event for other components to update
    document.dispatchEvent(new CustomEvent('languageChanged', { 
      detail: { language: this.currentLanguage } 
    }));
  }
}

// Create global instance
const i18n = new I18n();

// Export for use in other modules
export default i18n;


// The four cards above the main chart and the slim bar that stands in for them
// once they are scrolled away (js/modules/cards.js). Labels are the page's own:
// "IRR verwachting" / "Expected IRR", "CAPM Norm".
export const CARDS_TEXT = {
  nl: {
    year: 'Jaar',
    hint: 'Wijs een jaar aan in de grafiek; klik om het vast te zetten.',
    hintTouch: 'Tik op een jaar in de grafiek om het vast te zetten.',
    unpin: 'Terug naar het laatste jaar',
    irr: 'Verwacht rendement',
    irrLine: 'IRR van een modelinvestering',
    adjust: 'Aannames aanpassen \u2192',
    capm: 'Vereist rendement (CAPM norm)',
    capmLine: 'Het minimale rendement dat investeerders vragen bij een gegeven risico',
    diff: 'Verschil (IRR \u2212 CAPM)',
    norm: { above: '\u25B2 BOVEN NORM', below: '\u25BC ONDER NORM', equal: 'GELIJK AAN NORM' },
    normSince: { above: year => `Boven de norm sinds ${year}`, below: year => `Onder de norm sinds ${year}` },
    normFirst: { above: 'Eerste jaar boven de norm', below: 'Eerste jaar onder de norm' },
    types: 'IRR per beleggerstype',
    vsDefault: 't.o.v. standaard',
    pp: '%-punt',
    box: { min: 'min', med: 'mediaan', max: 'max' },
    short: { irr: 'IRR', capm: 'CAPM', diff: 'Verschil' },
    typeNames: { institutional: 'Institutioneel', private: 'Particulier', foreign: 'Bedrijfsmatig' },
    typeShort: { institutional: 'Inst.', private: 'Part.', foreign: 'Bedr.' },
    switchTo: name => `Toon ${name}`,
  },
  en: {
    year: 'Year',
    hint: 'Point at a year in the chart; click to pin it.',
    hintTouch: 'Tap a year in the chart to pin it.',
    unpin: 'Back to the latest year',
    irr: 'Expected return',
    irrLine: 'IRR of a model investment',
    adjust: 'Adjust assumptions \u2192',
    capm: 'Required return (CAPM norm)',
    capmLine: 'The minimum return investors ask for a given level of risk',
    diff: 'Difference (IRR \u2212 CAPM)',
    norm: { above: '\u25B2 ABOVE NORM', below: '\u25BC BELOW NORM', equal: 'AT NORM' },
    normSince: { above: year => `Above the norm since ${year}`, below: year => `Below the norm since ${year}` },
    normFirst: { above: 'First year above the norm', below: 'First year below the norm' },
    types: 'IRR by investor type',
    vsDefault: 'vs default',
    pp: 'pp',
    box: { min: 'min', med: 'median', max: 'max' },
    short: { irr: 'IRR', capm: 'CAPM', diff: 'Difference' },
    typeNames: { institutional: 'Institutional', private: 'Private', foreign: 'Corporate' },
    typeShort: { institutional: 'Inst.', private: 'Priv.', foreign: 'Corp.' },
    switchTo: name => `Show ${name}`,
  },
};


// The sensitivity readouts (js/modules/sensitivity.js): the move of the return
// in percentage points, for one year, and the step it answers. `v` is the
// value, already formatted.
export const SENSITIVITY_TEXT = {
  nl: {
    pp: '%-punt',
    mortgage_rate: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1,00 %-punt hypotheekrente`,
    cpb_inflation: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1,00 %-punt inflatie`,
    transfer_tax: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1,00 %-punt overdrachtsbelasting`,
    monthly_rent: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1% maandhuur`,
    property_price: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1% transactieprijs`,
    ltv: (year, v) => `IRR ${year}: ${v} bij +1 %-punt LTV`,
    opCost: (year, v) => `IRR ${year}: ${v} bij +1 %-punt exploitatiekosten`,
    period: (year, v) => `IRR ${year}: ${v} bij +1 jaar houdperiode`,
  },
  en: {
    pp: 'pp',
    mortgage_rate: (year, v) => `IRR sensitivity ${year}: ${v} for +1.00 pp mortgage rate`,
    cpb_inflation: (year, v) => `IRR sensitivity ${year}: ${v} for +1.00 pp inflation`,
    transfer_tax: (year, v) => `IRR sensitivity ${year}: ${v} for +1.00 pp transfer tax`,
    monthly_rent: (year, v) => `IRR sensitivity ${year}: ${v} for +1% monthly rent`,
    property_price: (year, v) => `IRR sensitivity ${year}: ${v} for +1% property price`,
    ltv: (year, v) => `IRR ${year}: ${v} for +1 pp LTV`,
    opCost: (year, v) => `IRR ${year}: ${v} for +1 pp operating costs`,
    period: (year, v) => `IRR ${year}: ${v} for +1 year holding period`,
  },
};
