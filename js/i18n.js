// i18n.js - Internationalization system

const translations = {
  en: {
    // Main UI
    'Main analysis': 'Monitor',
    'Average': 'Average',
    // The page's title block, the main block and the box view's note
    'Page title': 'Mid-Market Rental Investment Climate Monitor',
    'Page subtitle': 'This monitor compares the expected return on an investment in Dutch mid-market rental housing with the return investors require, for every year since 2010. When the expected return is higher, the investment climate is favourable on average.',
    'Compare investor types': 'Compare investor types (Data) \u2192',
    'Box note': 'The boxes show the minimum, first quartile, median, third quartile and maximum of the illustrated returns; these are not actual data. The orange line is the CAPM Norm.',
    'Average note': '* Average of the institutional, private and corporate investor types; a weighted average will follow.',
    // The curve editor's head
    'Adjust the inputs': 'Adjust the inputs',
    'Editor hint': 'Drag a point or type a value below. Double-click a point to reset it.',
    'Editor hint touch': 'Drag a point or type a value below. Double-tap a point to reset it.',
    'Editor hint phone': 'Tap a year and type a value.',
    'Reset year': 'reset',
    // The input frame's groups, its hint for Investor and Model, its restore
    'Group market': 'Market',
    'Group investor': 'Investor',
    'Group model': 'DCF model',
    'Inputs hint': 'Move a slider or type a value; the chart follows at once.',
    'Restore defaults': 'Restore defaults',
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
    'Property price': 'Average sale price',
    // The sale price's unit in the editor, which counts it in thousands of euros
    'Unit thousand euros': '(€ ×1,000)',
    // Under the editor's head while the sale price is the parameter
    'Price note': '* The model buys at 80% of this price.',
    'Property price growth (YoY)': 'Property price growth (YoY)',
    'Property price growth (10Y)': 'Property price growth (10Y)',
    'Return': 'Return',
    'Year': 'Year',
    
    // Additional common terms
    'CAPM Norm': 'CAPM Norm',
    'Transfer Tax': 'Transfer Tax',
    'Transfer tax': 'Transfer tax',
    'IRR Analysis': 'IRR Analysis',
    'Chart keys': 'IRR chart. Left and Right choose a year, Enter pins it, Escape unpins.',
    'Cloud note': "The blue line is the Monitor's estimate from current data and the model; returns of individual investors vary around it. The dots illustrate this variation and are not actual data.",
    'Demo mode': 'Explanations',
    'Reset This Parameter': 'Reset this parameter',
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
    'Line Chart': 'Line',
    'Box Plot': 'Box plot',
    // Tooltip / hint strings
    'Sensitivity:': 'Sensitivity:',
    'for 1% increase': 'for 1% increase',
    'for +1 year': 'for +1 year',
    'Rent growth = CPB + spread': 'Rent growth = CPB + spread',
    'For years beyond 2026': 'For years beyond 2026',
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
    'Edited value': 'edited value',
    'Edited legend': 'edited, not the default value',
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
    // The switch for the hints in the header, with its state
    'Demo on': 'Explanations: On',
    'Demo off': 'Explanations: Off',
    // What the two switches in the Model group use, on and off
    'CPB growth on': 'On: rent and exit value follow inflation (CPB).',
    'CPB growth off': 'Off: uses the average rent increase (CBS) and the price change of existing homes (CBS), 1 and 10 years, of the purchase year.',
    'Rf follows on': 'On: the risk-free rate moves with a change to the mortgage rate.',
    'Rf follows off': 'Off: uses the published risk-free rate (DNB).',
    // The switch in the risk-free rate row on the Data tab
    'Rf use bond': 'Use government bond yield'
  },
  nl: {
    // Main UI
    'Main analysis': 'Monitor',
    'Average': 'Gemiddeld',
    // The page's title block, the main block and the box view's note
    'Page title': 'Monitor Investeringsklimaat Middenhuur',
    'Page subtitle': 'Deze monitor vergelijkt jaarlijks het verwachte rendement op een investering in middenhuurwoningen met het rendement dat investeerders vereisen. Is het verwachte rendement hoger, dan is het investeringsklimaat gemiddeld gezien gunstig.',
    'Compare investor types': 'Vergelijk beleggerstypen (Data) \u2192',
    'Box note': 'De boxen tonen minimum, eerste kwartiel, mediaan, derde kwartiel en maximum van de geïllustreerde rendementen; dit zijn geen werkelijke data. De oranje lijn is de CAPM-norm.',
    'Average note': '* Gemiddelde van de beleggerstypen Institutioneel, Particulier en Bedrijfsmatig; een gewogen gemiddelde volgt.',
    // The curve editor's head
    'Adjust the inputs': 'Gegevens aanpassen',
    'Editor hint': 'Sleep een punt of typ hieronder een waarde. Dubbelklik op een punt om het te herstellen.',
    'Editor hint touch': 'Sleep een punt of typ hieronder een waarde. Dubbeltik op een punt om het te herstellen.',
    'Editor hint phone': 'Tik op een jaar en typ een waarde.',
    'Reset year': 'herstellen',
    // The input frame's groups, its hint for Investor and Model, its restore
    'Group market': 'Markt',
    'Group investor': 'Belegger',
    'Group model': 'DCF-model',
    'Inputs hint': 'Verschuif of typ een waarde; de grafiek verandert direct mee.',
    'Restore defaults': 'Standaard herstellen',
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
    'Property price': 'Gemiddelde verkoopprijs',
    'Unit thousand euros': '(€ ×1.000)',
    // Under the editor's head while the sale price is the parameter
    'Price note': '* Het model koopt tegen 80% van deze prijs.',
    'Property price growth (YoY)': 'Prijsstijgingen Leegwaarde',
    'Property price growth (10Y)': 'Gemiddelde Jaarlijkse Prijsstijging (10 Jaar)',
    'Return': 'Rendement',
    'Year': 'Jaar',
    
    // Additional common terms
    'CAPM Norm': 'CAPM-norm',
    'Transfer Tax': 'Overdrachtsbelasting',
    'Transfer tax': 'Overdrachtsbelasting',
    'IRR Analysis': 'IRR-analyse',
    'Chart keys': 'IRR-grafiek. Links en rechts kiezen een jaar, Enter zet het vast, Escape maakt het los.',
    'Cloud note': 'De blauwe lijn is de schatting van de Monitor op basis van actuele data en het model; het rendement van individuele beleggers varieert daaromheen. De stippen illustreren deze spreiding en zijn geen werkelijke data.',
    'Demo mode': 'Uitleg',
    'Reset This Parameter': 'Deze parameter herstellen',
    // Chart legend / tooltip labels
    'Expected IRR': 'IRR verwachting',
    'Reference IRR': 'Referentie-IRR',
    'IRR with customized DCF': 'IRR met aangepaste DCF',
    'CAPM norm with customized DCF': 'CAPM-norm met aangepaste DCF',
    'Plan': 'Plan',
    'IRR Distribution': 'IRR Verdeling',
    'Median': 'Mediaan',
    'IRR above CAPM norm': 'IRR boven CAPM-norm',
    'IRR below CAPM norm': 'IRR onder CAPM-norm',
    // Page chrome
    'Property Investment Analysis': 'Vastgoedbeleggingen Analyse',
    'Line Chart': 'Lijn',
    'Box Plot': 'Boxplot',
    // Tooltip / hint strings
    'Sensitivity:': 'Gevoeligheid:',
    'for 1% increase': 'voor 1% stijging',
    'for +1 year': 'voor +1 jaar',
    'Rent growth = CPB + spread': 'Huurgroei = CPB + opslag',
    'For years beyond 2026': 'Voor jaren na 2026',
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
    'Edited value': 'aangepaste waarde',
    'Edited legend': 'aangepast, niet de standaardwaarde',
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
    'Demo on': 'Uitleg: Aan',
    'Demo off': 'Uitleg: Uit',
    'CPB growth on': 'Aan: huur en exitwaarde volgen de inflatie (CPB).',
    'CPB growth off': 'Uit: gebruikt de gemiddelde huurverhoging (CBS) en de prijsontwikkeling bestaande koopwoningen (CBS), 1 en 10 jaar, van het aankoopjaar.',
    'Rf follows on': 'Aan: de risicovrije rente beweegt mee met een wijziging van de hypotheekrente.',
    'Rf follows off': 'Uit: gebruikt de gepubliceerde risicovrije rente (DNB).',
    'Rf use bond': 'Rente op staatsobligaties gebruiken'
  }
};

// The words of the modules that keep their own tables, each looked up there in
// that module's own way.

// demo.js: the notes demo mode shows beside an element, by the name demo.js
// keeps each element under
export const DEMO_TEXT = {
  nl: {
    typeButton: 'Toont het rendement met de belastingen en huidige instellingen van elk type.',
    curveDrag: 'Sleep een punt omhoog of omlaag, of zijwaarts over meerdere jaren. Dubbelklik zet een punt terug.',
    curveDragTouch: 'Sleep een punt omhoog of omlaag, of zijwaarts over meerdere jaren. Dubbeltik zet een punt terug.',
    curveNumber: 'De waarde van dat jaar. Typ en druk op Enter; Tab gaat naar het volgende jaar.',
    resetAll: 'Zet alle gegevens terug: markt, belegger en DCF-model. Het gekozen type blijft.',
    groupMarket: 'Markt: de gegevens per jaar, zoals hypotheekrente, huur en prijs.',
    groupInvestor: 'Belegger: de instellingen per beleggerstype: LTV, opslag en houdperiode.',
    groupModel: 'DCF-model: de instellingen die voor alle typen gelden.',
    inputSlider: 'Sleep om in te stellen; de grafiek, de kaarten en de Data-tab volgen direct.',
    inputValue: 'Typ een waarde en druk op Enter of klik weg. Esc zet het getal terug.',
    inputValueTouch: 'Typ een waarde en druk op Enter of tik ernaast.',
    inputReset: 'Zet alleen deze waarde terug op de standaard.',
    inputSwitch: 'Zet aan of uit; de grafiek volgt direct. Eronder staat wat dan gebruikt wordt.',
    inputLocked: 'Kies dit type bovenaan, of Gemiddeld, om deze kolom aan te passen.',
    demoToggle: 'Zet deze notities uit; de keuze blijft bewaard.',
    chartYear: 'Wijs een jaar aan; de kaarten tonen dat jaar. Klik om het vast te zetten.',
    chartYearTouch: 'Tik op een jaar; de kaarten tonen dat jaar en het blijft vastgezet.',
    chartPin: 'Het vastgezette jaar. Klik op \u00d7 om terug te gaan naar het laatste jaar.',
    chartPinTouch: 'Het vastgezette jaar. Tik op \u00d7 om terug te gaan naar het laatste jaar.',
    typeSummary: 'De instellingen van dit type. Klik om ze onder de grafiek aan te passen, bij Belegger.',
    typeSummaryTouch: 'De instellingen van dit type. Tik om ze onder de grafiek aan te passen, bij Belegger.',
    pageTitle: 'Middenhuurwoningen zijn huurwoningen met een huurprijs tussen de sociale huur en de vrije sector.',
    termIrr: 'IRR (internal rate of return): het gemiddelde jaarlijkse rendement van de modelinvestering over de houdperiode, van aankoop tot verkoop.',
    termCapm: 'CAPM-norm: het rendement dat investeerders vereisen, opgebouwd uit de risicovrije rente, een risicopremie maal \u03b2 en een liquiditeitspremie.',
    termBeta: '\u03b2: hoe sterk het rendement op woningen meebeweegt met de aandelenmarkt; 0,63 betekent ongeveer twee derde zo sterk.',
    termLiq: 'Liquiditeitspremie: extra rendement omdat een woning minder snel te verkopen is dan een aandeel.',
    termLtv: 'LTV (loan-to-value): het deel van de aankoopprijs dat met een lening wordt gefinancierd.',
    typesTick: 'Het streepje geeft de CAPM-norm aan.',
  },
  en: {
    typeButton: "Shows the return with each type's taxes and current settings.",
    curveDrag: 'Drag a point up or down, or sideways across several years. Double-click undoes a point.',
    curveDragTouch: 'Drag a point up or down, or sideways across several years. Double-tap undoes a point.',
    curveNumber: "That year's value. Type and press Enter; Tab goes to the next year.",
    resetAll: 'Restores every input: market, investor and DCF model. The chosen type stays.',
    groupMarket: 'Market: the values per year, such as the mortgage rate, rent and price.',
    groupInvestor: 'Investor: the settings per investor type: LTV, spread and holding period.',
    groupModel: 'DCF model: the settings that hold for every type.',
    inputSlider: 'Drag to set; the chart, the cards and the Data tab follow at once.',
    inputValue: 'Type a value and press Enter or click away. Esc puts the number back.',
    inputValueTouch: 'Type a value and press Enter or tap elsewhere.',
    inputReset: 'Restores only this value to its default.',
    inputSwitch: 'Switch on or off; the chart follows at once. Below it stands what is then used.',
    inputLocked: 'Choose this type at the top, or Average, to change this column.',
    demoToggle: 'Turns these notes off; the choice is kept.',
    chartYear: 'Point at a year; the cards show that year. Click to pin it.',
    chartYearTouch: 'Tap a year; the cards show that year and it stays pinned.',
    chartPin: 'The pinned year. Click \u00d7 to go back to the latest year.',
    chartPinTouch: 'The pinned year. Tap \u00d7 to go back to the latest year.',
    typeSummary: "This type's settings. Click to change them under the chart, in Investor.",
    typeSummaryTouch: "This type's settings. Tap to change them under the chart, in Investor.",
    pageTitle: 'Mid-market rental homes have rents between social housing and the free sector, where the starting rent has no cap.',
    termIrr: 'IRR (internal rate of return): the average yearly return of the model investment over the holding period, from purchase to sale.',
    termCapm: 'CAPM norm: the return investors require, made up of the risk-free rate, a risk premium times \u03b2, and a liquidity premium.',
    termBeta: '\u03b2: how strongly housing returns move with the stock market; 0.63 means about two thirds as strongly.',
    termLiq: 'Liquidity premium: extra return for the fact that a home cannot be sold as quickly as a share.',
    termLtv: 'LTV (loan-to-value): the share of the purchase price financed with a loan.',
    typesTick: 'The tick marks the CAPM norm.',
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
    // The page says which language it is in, for the browser and for screen
    // readers; the tab's title follows with the rest (data-i18n on <title>).
    if (document.documentElement) document.documentElement.lang = this.currentLanguage;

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
    unpin: 'Terug naar het laatste jaar',
    irr: 'Verwacht rendement',
    irrLine: 'IRR van een modelinvestering',
    capm: 'Vereist rendement (CAPM-norm)',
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
    unpin: 'Back to the latest year',
    irr: 'Expected return',
    irrLine: 'IRR of a model investment',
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
    property_price: (year, v) => `Gevoeligheid IRR ${year}: ${v} bij +1% gemiddelde verkoopprijs`,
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
    property_price: (year, v) => `IRR sensitivity ${year}: ${v} for +1% average sale price`,
    ltv: (year, v) => `IRR ${year}: ${v} for +1 pp LTV`,
    opCost: (year, v) => `IRR ${year}: ${v} for +1 pp operating costs`,
    period: (year, v) => `IRR ${year}: ${v} for +1 year holding period`,
  },
};

// input-groups.js: the Investor and Model groups of the input frame
export const INPUTS_TEXT = {
  nl: {
    institutional: 'Institutioneel',
    private: 'Particulier',
    foreign: 'Bedrijfsmatig',
    short: { institutional: 'Inst.', private: 'Part.', foreign: 'Bedr.' },
    ltv: 'Loan-to-value',
    mortgage_spread: 'Renteopslag',
    mortgage_spread_sub: 'bovenop de basishypotheekrente',
    period: 'Houdperiode',
    years: 'jaar',
    sensLtv: year => `IRR ${year} bij +1 %-punt`,
    sensPeriod: year => `IRR ${year} bij +1 jaar`,
    taxes: 'Belastingen',
    transfer_tax: 'Overdrachtsbelasting',
    corporate_tax: 'Vennootschapsbelasting',
    vat: 'Btw',
    box3: 'Box 3 (bij de LTV)',
    source: 'Bron',
    returnBlock: 'Verwacht rendement',
    normBlock: 'Vereist rendement (CAPM-norm)',
    opCost: 'Exploitatiekosten',
    rentSpread: 'Huuropslag op CPB-inflatie',
    longtermInflation: 'Langetermijninflatie (CPB)',
    useCpbExit: 'Gebruik CPB-gebaseerde groei',
    beta: 'Beta',
    liqPremium: 'Liquiditeitspremie',
    rfFollowsMortgage: 'Risicovrije rente volgt de hypotheekrente',
    resetOne: 'Standaard herstellen',
    changedTab: 'Bevat een gewijzigde waarde',
    spreadShort: 'opslag',
    summaryTitle: 'Aanpassen onder de grafiek, bij Belegger',
  },
  en: {
    institutional: 'Institutional',
    private: 'Private',
    foreign: 'Corporate',
    short: { institutional: 'Inst.', private: 'Priv.', foreign: 'Corp.' },
    ltv: 'Loan-to-value',
    mortgage_spread: 'Mortgage spread',
    mortgage_spread_sub: 'on top of the base mortgage rate',
    period: 'Holding period',
    years: 'years',
    sensLtv: year => `IRR ${year} for +1 pp`,
    sensPeriod: year => `IRR ${year} for +1 year`,
    taxes: 'Taxes',
    transfer_tax: 'Transfer tax',
    corporate_tax: 'Corporate tax',
    vat: 'VAT',
    box3: 'Box 3 (at the LTV)',
    source: 'Source',
    returnBlock: 'Expected return',
    normBlock: 'Required return (CAPM norm)',
    opCost: 'Operating costs',
    rentSpread: 'Rent spread over CPB inflation',
    longtermInflation: 'Long-term inflation (CPB)',
    useCpbExit: 'Use CPB-based growth',
    beta: 'Beta',
    liqPremium: 'Liquidity premium',
    rfFollowsMortgage: 'Risk-free rate follows the mortgage rate',
    resetOne: 'Restore default',
    changedTab: 'Holds a changed value',
    spreadShort: 'spread',
    summaryTitle: 'Change these under the chart, in Investor',
  },
};
