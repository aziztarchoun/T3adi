export const LANGUAGES = ["ar", "fr", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

export const languageLabels: Record<Language, string> = {
  ar: "العربية",
  fr: "Français",
  en: "English",
};

export const languageAbbr: Record<Language, string> = {
  ar: "ع",
  fr: "FR",
  en: "EN",
};

export const translations = {
  ar: {
    appName: "تعدي؟",
    menu: "فتح القائمة",
    report: "الإبلاغ عن مشكلة",
    disclaimer: "بيانات مجتمعية، ليست بيانات رسمية لحالة الطرق",
    chooseLanguage: "اللغة",
    reportTitle: "الإبلاغ عن مشكلة",
    reportSafetyNote:
      "ما تستعملش الخريطة وإنت تسوق. بلّغ كي تكون واقف أو راكب.",
    reportRequiredHint: "اختر نوع الخطر ومستوى الخطورة أولاً.",
    confidenceLevel: {
      unconfirmed: "ما تأكّدش بعد",
      confirmed: "مؤكّد",
      contested: "مشكوك فيه",
    },
    confidenceReason: {
      unconfirmed: "حتّى حدّ آخر ما أكّدو.",
      confirmed: "{count} من الناس أكّدوه.",
      contested: "بعد آخر تأكيد، فمّا شكون تعدّى ولا قال زال الخطر.",
    },
    reportStatus: "الحالة",
    statusLabel: {
      active: "نشط",
      resolved: "زال الخطر",
      expired: "منتهي الصلاحية",
      hidden: "مخفي",
    },
    clearedHelp:
      "إذا الخطر ما زال موجود، قول «ما زال موجودًا» باش يرجع للخريطة.",
    routePlanner: "تقييم الطريق",
    routeDestination: "الوجهة",
    routeDestinationPlaceholder:
      "ابحث عن شارع أو مدينة أو مكان أو أدخل الإحداثيات...",
    routeHint: "اختر مكانًا من الاقتراحات، أو أدخل الإحداثيات مباشرة.",
    routeCheck: "فحص مخاطر الطريق",
    routeLoading: "جاري حساب الطريق...",
    routeError: "تعذر حساب الطريق. تحقق من الموقع والاتصال.",
    routeServiceDown: "الخدمة غير متوفرة مؤقتًا. أعد المحاولة بعد بضع دقائق.",
    routeRisk: "مخاطر الطريق",
    routeRiskLow: "منخفض",
    routeRiskModerate: "متوسط",
    routeRiskHigh: "مرتفع",
    routeNoHazards: "لا توجد مخاطر مُبلّغ عنها على هذا الطريق.",
    noReportsNotClear: "هذا لا يعني أن الطريق سالك.",
    routeHazardCount: "مخاطر مُبلَّغ عنها: {count}",
    routeOneHazard: "خطر واحد مُبلَّغ عنه",
    routeOneBlocked: "خطر واحد مُبلَّغ عنه، والثنية مسكّرة",
    routeWithOneBlocked: "، والثنية مسكّرة في بلاصة",
    routeWithBlocked: "، والثنية مسكّرة في {count} بلايص",
    routeFromStart: "على بعد {distance} من الانطلاق",
    routeAlternatives: "الطرق البديلة",
    routeRecommended: "الطريق المقترح",
    routeAlternative: "بديل",
    routeRecommendFastest: "الطريق الأسرع",
    routeRecommendSameTime: "نفس المدة",
    routeRecommendSaferOne: "يتجنب خطرًا واحدًا مُبلَّغًا عنه، {time}",
    routeRecommendSaferMany: "يتجنب {count} مخاطر مُبلَّغ عنها، {time}",
    routeRecommendSaferGeneric: "مخاطر مُبلَّغ عنها أقل، {time}",
    routeMinutesShort: "د",
    routeHoursShort: "س",
    routeKmUnit: "كم",
    routeScoreHelp: "كيف يتم احتساب النتيجة؟",
    routeScoreHelpText:
      "تعتمد النتيجة على بلاغات المجتمع القريبة من الطريق وثقتها. هذه البيانات غير رسمية.",
    routeHazardDistance: "المسافة عن الطريق",
    routeHazardAge: "تم التبليغ",
    openGoogleMaps: "فتح في Google Maps",
    close: "إغلاق",
    location: "الموقع",
    reportLocation: "موقع البلاغ",
    adjustLocation: "تعديل الموقع على الخريطة",
    locationPromptTitle: "خلّينا نحدّد موقعك",
    locationPromptBody:
      "اسمح بالموقع باش نفتحلك الخريطة من بلاصتك. نحتفظوا بآخر موقع على جهازك فقط وما نتبعوكش.",
    allowLocation: "السماح بالموقع",
    testLocations: "للتجربة فقط",
    locationOutsideTunisia:
      "تم اكتشاف موقع خارج تونس (مثل ماليزيا). تم تثبيت الخريطة في تونس للاختبار.",
    safariLocationHint:
      "سفاري يتطلب تفعيل الموقع من إعدادات الموقع أو استخدام HTTPS.",
    continueWithoutLocation: "المواصلة بدون موقع",
    locationRequesting: "جاري تحديد موقعك...",
    hazardType: "نوع الخطر",
    allTypes: "كل الأنواع",
    severity: "الخطورة",
    allSeverities: "كل المستويات",
    filters: "الفلاتر",
    resetFilters: "إعادة الضبط",
    positionUncertain:
      "موقعك غير دقيق حاليًا. انتظر قليلًا أو اخرج إلى مكان مفتوح حتى يوضع البلاغ على الطريق الصحيح.",
    characterCount: "عدد الأحرف",
    step: "الخطوة",
    next: "التالي",
    back: "رجوع",
    reviewReport: "مراجعة البلاغ",
    submit: "إرسال",
    submitting: "جارٍ الإرسال...",
    detailsType: "نوع الخطر",
    voteLabel: {
      still_there: "ما زال موجودًا",
      cleared: "زال الخطر",
    },
    passage: "نجّمت نتعدّى",
    passageCount: "تعدّاو",
    passageLatest: "آخر مرّة {age}",
    passageVehiclePrompt: "بشنوة تعدّيت؟ (اختياري)",
    vehicleLabel: {
      car: "كرهبة",
      high_vehicle: "كرهبة عالية",
    },
    loading: "جاري تحميل البلاغات...",
    loadError: "تعذّر تحميل البلاغات. تحقّق من اتصالك.",
    reportSuccess: "تم إرسال البلاغ بنجاح.",
    myAnswer: "إجابتك",
    changeAnswer: "بدّلها",
    answerTooFar: "تنجّم تجاوب كان كي تكون قريب من الخطر، في حدود 2 كم.",
    answerNeedsLocation:
      "فعّل موقعك باش تجاوب: الإجابات تكون كان من بلاصة قريبة.",
    reportEnded: "انتهى هذا البلاغ ولم يعد على الخريطة.",
    sendError: "تعذّر الإرسال. حاول مرة أخرى.",
    voteSuccess: "تم حفظ إجابتك.",
    reportError: "تعذر إرسال البلاغ. حاول مرة أخرى.",
    flagReport: "التبليغ عن بلاغ كاذب أو مسيء",
    flagging: "جاري الإبلاغ...",
    flagSent: "وصلنا تبليغك. شكرًا.",
    emptyReports: "لا توجد بلاغات هنا بعد.",
    search: "بحث عن مكان",
    searchPlaceholder: "شارع أو مكان",
    searchSubmit: "بحث",
    directions: "المسار",
    searching: "جاري البحث...",
    searchError: "لم يتم العثور على هذا المكان.",
    zoomIn: "تكبير الخريطة",
    zoomOut: "تصغير الخريطة",
    mapControls: "أدوات الخريطة",
    centerLocation: "العودة إلى موقعي",
    reportSiteIssue: "الإبلاغ عن مشكلة في الموقع",
    backToMap: "الرجوع إلى الخريطة",
    contact: "اتصل بنا",
    sourceCode: "الشيفرة المصدرية (GitHub)",
    how: {
      title: "كيف تعمل تعدّي؟",
      intro: "اللي تعدّى قبلك، يقلّك.",
      driversTitle: "البلاغات تأتي من السائقين",
      driversText:
        "ليست من الشرطة ولا من مصدر رسمي. أوقف سيارتك قبل أن ترسل بلاغًا.",
      emptyTitle: "لا توجد بلاغات؟ هذا لا يعني أن الطريق سالك",
      emptyText: "ربما لم يبلّغ أحد عن الخطر بعد. كن حذرًا، خاصة عند المطر.",
      confidenceTitle: "بعض البلاغات مؤكّدة أكثر من غيرها",
      confidenceText: {
        confirmed: "شخصان على الأقل يؤكّدانه.",
        unconfirmed: "شخص واحد فقط بلّغ عنه.",
        contested: "بعد آخر تأكيد، تعدّى شخص من هناك أو قال إن الخطر زال.",
      },
      expiryTitle: "البلاغات تختفي مع الوقت",
      expiryText: "إذا لم يؤكّده أحد من جديد، يختفي البلاغ من الخريطة بعد:",
      expiry: {
        flooding: "8 ساعات",
        blocked: "6 ساعات",
        accident_obstacle: "6 ساعات",
        other: "24 ساعة",
        pothole: "90 يومًا",
      },
      emergencyTitle: "في حالة الطوارئ، اتصل",
      emergencyText: "تعدّي؟ لا تُعلم الإسعاف ولا الشرطة.",
      emergency: {
        "197": ["الشرطة", "في المدن"],
        "193": ["الحرس الوطني", "خارج المدن"],
        "190": ["الإسعاف", "SAMU"],
        "198": ["الحماية المدنية", "الحرائق والإنقاذ"],
      },
    },
    privacy: {
      title: "الخصوصية",
      intro:
        "تعدي؟ بلا حسابات، بلا إعلانات وبلا تتبّع للزوار. لا نطلب أبدًا اسمك أو رقم هاتفك أو بريدك الإلكتروني. هذا ما يحفظه التطبيق ومن تصله البيانات.",
      sections: [
        {
          title: "معرّفك",
          items: [
            [
              "ما هو؟",
              "رمز عشوائي ينشئه متصفحك أول مرة ترسل فيها بلاغًا أو إجابة أو تبليغًا عن بلاغ كاذب أو مسيء. يُرسل مع كل واحد منها.",
            ],
            [
              "ما فائدته؟",
              "حتى نحسب كل شخص مرة واحدة ونحدّ من الإساءة. لا يقول شيئًا عنك أو عن هاتفك، لكنه يربط بين كل ما ترسله. المستخدمون الآخرون لا يرونه. إذا أُخفيت عدة بلاغات لك بعد تبليغ الناس عنها، يتوقف الإرسال من جهازك لمدة 30 يومًا.",
            ],
            [
              "كيف تحذفه؟",
              "امسح بيانات هذا الموقع الإلكتروني في متصفحك. يختفي الرمز من هاتفك، لكن ما أرسلته من قبل يبقى على خادمنا.",
            ],
          ],
        },
        {
          title: "ما يحفظه خادمنا",
          items: [
            [
              "البلاغ",
              "مكانه ونوعه وخطورته ووقته، مع معرّفك. المكان هو موقع هاتفك عندما تبلّغ.",
            ],
            [
              "الإجابة",
              "«ما زال موجودًا» أو «زال الخطر» أو «نجّمت نتعدّى»، ونوع الكرهبة إذا اخترته، والوقت، مع معرّفك.",
            ],
            ["التبليغ عن بلاغ كاذب أو مسيء", "السبب والوقت، مع معرّفك."],
            [
              "ما يراه الجميع",
              "البلاغات وأوقاتها وعدد الإجابات، ومتى تعدّى آخر شخص وبأي نوع كرهبة.",
            ],
            [
              "كم من الوقت؟",
              "البلاغات القديمة تختفي من الخريطة لكنها تبقى في قاعدة بياناتنا. لا يُحذف منها شيء تلقائيًا. كل ليلة تُرسل نسخة مشفّرة إلى خدمة تخزين خارجية. نحتفظ بـ14 نسخة يومية و8 نسخ أسبوعية.",
            ],
          ],
        },
        {
          title: "ما يبقى على هاتفك",
          intro: "مسح بيانات هذا الموقع الإلكتروني يحذف كل هذا.",
          items: [
            ["آخر موقع لك", "حتى تُفتح الخريطة هناك في المرة القادمة."],
            ["أماكنك الأخيرة", "آخر 6 أماكن اخترتها في البحث."],
            [
              "لاستعمال التطبيق دون اتصال",
              "آخر البلاغات التي تم تحميلها وأجزاء من الخريطة.",
            ],
            [
              "البلاغات دون اتصال",
              "تنتظر على هاتفك وتُرسل عندما يعود الاتصال.",
            ],
            ["إجاباتك الأخيرة", "لنعرض عليك ما أجبت به، لمدّة ساعة."],
            ["إعداداتك", "لغتك مثلًا."],
          ],
        },
        {
          title: "متى يُرسل موقعك؟",
          intro:
            "فقط إذا سمحت بالموقع. عندها يتابع التطبيق موقعك ما دام مفتوحًا، لكنه لا يرسله إلا في هذه الحالات:",
          items: [
            ["عندما ترسل بلاغًا", "موقعك الدقيق."],
            [
              "عندما تجاوب على بلاغ",
              "موقعك الدقيق، للتأكد من أنك قريب فقط. لا نحتفظ به.",
            ],
            [
              "عندما تطلب مسارًا من مكانك",
              "موقعك الدقيق. أثناء السياقة مع التنبيهات، يُرسل من جديد إذا خرجت عن الطريق.",
            ],
            [
              "عندما تبحث عن مكان",
              "موقعك مقرّبًا إلى حوالي 1 كم، حتى تظهر الأماكن القريبة أولًا. دون السماح بالموقع، نرسل وسط الخريطة.",
            ],
            [
              "عندما تنظر إلى الخريطة",
              "تُفتح وأنت في وسطها، أو على آخر موقع لك. تصل المنطقة المعروضة إلى خادمنا وإلى خدمة الخريطة، ويمكن أن تدلّ على مكانك. نفس الشيء أثناء السياقة.",
            ],
            [
              "ما نحتفظ به",
              "موقع بلاغاتك. عمليات البحث والمسارات والمناطق المعروضة لا تُحفظ في قاعدة بياناتنا.",
            ],
          ],
        },
        {
          title: "من تصله البيانات أيضًا؟",
          intro:
            "البحث والمسارات تمرّ عبر خادمنا. لا يصل عنوان IP الخاص بك ولا معرّفك إلى Photon وOpenRouteService.",
          items: [
            [
              "الخريطة: MapTiler أو OpenFreeMap",
              "المنطقة التي تنظر إليها وعنوان IP الخاص بك.",
            ],
            ["الخطوط: Google Fonts", "عنوان IP الخاص بك."],
            [
              "البحث: Photon (komoot) أو OpenRouteService (HeiGIT)",
              "ما تكتبه، والموقع المقرّب، والنقطة الدقيقة عندما تضغط على الخريطة.",
            ],
            ["المسارات: OpenRouteService (HeiGIT)", "نقطة الانطلاق والوجهة."],
            [
              "الملخص اليومي: Telegram",
              "لكل بلاغ أُخفي تلقائيًا: مكانه ونوعه والأسباب المذكورة. دون معرّفك ولا عنوان IP الخاص بك.",
            ],
            [
              "Google Maps",
              "المسار وعنوان IP الخاص بك، فقط إذا ضغطت على «فتح في Google Maps». إذا لصقت رابط Google Maps، قد يفتحه خادمنا بدلًا منك، دون عنوان IP الخاص بك.",
            ],
          ],
        },
        {
          title: "عنوان IP الخاص بك",
          items: [
            [
              "عندما تستعمل التطبيق",
              "يصل إلى خادمنا، مثل أي موقع إلكتروني. لا نحتفظ بسجل للزيارات، والعنوان غير موجود في قاعدة بياناتنا.",
            ],
            [
              "عندما ترسل شيئًا",
              "تبقى صيغة مرمّزة منه في ذاكرة الخادم للحدّ من الإساءة، إلى أن يُعاد تشغيله.",
            ],
            [
              "عندما يحدث خلل في خادمنا",
              "يحتفظ سجل الأخطاء بالوقت وبالجزء المطلوب من الخدمة وبالخطأ. لا يحتفظ بعنوان IP الخاص بك ولا بمعرّفك ولا بموقعك.",
            ],
          ],
        },
      ],
      contactTitle: "أسئلة",
      contactText:
        "اطرحها على صفحة GitHub العامة للمشروع. تحتاج إلى حساب GitHub.",
      contactWarning:
        "كل الناس يمكنهم قراءة ما تكتبه هناك. لا تكتب معلومات خاصة، مثل اسمك أو رقم هاتفك أو عنوانك. إذا كان الموضوع خاصًا، قل فقط إنك تريد الحديث على انفراد.",
      contactAction: "اطرح سؤالًا على GitHub",
    },
    type: {
      flooding: "فيضان",
      pothole: "ثقوب",
      blocked: "طريق مقطوع",
      accident_obstacle: "حادث / عائق",
      other: "أخرى",
    },
    severityLabel: {
      caution: "رد بالك",
      dangerous: "ما تعدّيش",
      blocked: "مسكّرة",
    },
    offlineQueued: "أنت غير متصل — تم حفظ البلاغ وسيُرسل عند الاتصال.",
    offlineFlushed: "تم إرسال البلاغات المحفوظة ✓",
    offlineRefused: "البلاغات المحفوظة ما تبعثتش.",
    deviceBlocked:
      "الإرسال من هذا الجهاز متوقّف حتّى {date}. ما زلت تنجّم تستعمل الخريطة وتقارن الطرق.",
    yourLocation: "موقعك الحالي",
    routeToggle: "تقييم الطريق",
    routeToggleActive: "إنهاء الطريق",
    routeSearchPlaceholder: "ابحث عن الوجهة...",
    needLocationToReport: "نحتاج موقعك لإرسال بلاغ من مكانك.",
    reportShort: "بلّغ",
    pasteLinkHint: "يمكنك أيضًا لصق رابط Google Maps.",
    showMap: "عرض الخريطة",
    chooseTypeHint: "اختر نوع الخطر",
    chooseSeverityHint: "اختر مستوى الخطورة",
    votePrompt: "تعدّيت من هنا؟",
    driveStart: "انطلق",
    driveBeta: "نسخة تجريبية",
    driveStop: "إيقاف",
    driveMute: "كتم الصوت",
    driveUnmute: "تشغيل الصوت",
    driveSafety:
      "لا تلمس الشاشة وأنت تسوق. اترك التطبيق مفتوحًا لتصلك التنبيهات.",
    drivePaused: "توقفت التنبيهات عندما غادرت التطبيق. عادت الآن.",
    driveWaitingGps: "في انتظار GPS...",
    driveGpsLost: "انقطعت إشارة GPS. التنبيهات متوقفة.",
    driveOffRoute: "أنت خارج الطريق. جاري إعادة الحساب...",
    driveArrived: "وصلت.",
    driveNothingAhead: "لا مخاطر مُبلَّغ عنها أمامك",
    driveOtherHazard: "خطر آخر",
    driveMetersUnit: "م",
    driveMoreHazards: "+{count} أخرى",
    driveHint:
      "«انطلق» ينبهك إلى المخاطر المُبلَّغ عنها أمامك. لا يعطي توجيهات للطريق.",
    routeDetails: "التفاصيل",
    googleMapsStopsHint:
      "يفتح Google Maps الطريق المختار نفسه. النقاط الوسطى موجودة لتثبيت المسار فقط.",
    startFromHere: "انطلق من هنا",
    droppedPin: "مكان محدد على الخريطة",
    routeStart: "الانطلاق",
    clearStart: "استعمال موقعي للانطلاق",
    clearSearch: "مسح البحث",
    recentSearches: "عمليات البحث الأخيرة",
    searchUnavailable: "البحث غير متاح حاليًا. أعد المحاولة بعد قليل.",
    linkError:
      "لم نجد المكان في هذا الرابط. ابحث عنه بالاسم أو الصق الإحداثيات.",
    outsideTunisia: "هذا المكان خارج تونس.",
    routeNoRoad: "لا يوجد طريق يصل إلى هذا المكان. اختر نقطة أقرب إلى طريق.",
    chooseStart:
      "اختر نقطة الانطلاق على الخريطة أو في البحث، ثم اضغط «انطلق من هنا».",
    locationDenied: "الموقع محظور. اسمح به في إعدادات المتصفح لهذا الموقع.",
    locationUnavailable: "تعذر تحديد موقعك. فعّل GPS وأعد المحاولة.",
    locationInsecure: "المتصفح يحتاج إلى اتصال HTTPS لمشاركة موقعك.",
    locationOutside: "أنت خارج تونس، لذلك لا يمكن استعمال موقعك.",
    installApp: "تثبيت التطبيق",
    installAction: "تثبيت",
    installBannerText: "أضفه لشاشة البداية للوصول السريع",
  },
  fr: {
    appName: "T3adi?",
    menu: "Ouvrir le menu",
    report: "Signaler un problème",
    disclaimer: "Données communautaires, pas officielles",
    chooseLanguage: "Langue",
    reportTitle: "Signaler un problème",
    reportSafetyNote:
      "N'utilisez pas la carte en conduisant. Signalez un danger à l'arrêt ou comme passager.",
    reportRequiredHint: "Choisissez d'abord le type de danger et sa gravité.",
    confidenceLevel: {
      unconfirmed: "Pas encore confirmé",
      confirmed: "Confirmé",
      contested: "Contesté",
    },
    confidenceReason: {
      unconfirmed: "Personne d'autre ne l'a confirmé.",
      confirmed: "{count} personnes le confirment.",
      contested:
        "Depuis la dernière confirmation, quelqu'un est passé ou a dit que c'est dégagé.",
    },
    reportStatus: "Statut",
    statusLabel: {
      active: "Actif",
      resolved: "Dégagé",
      expired: "Expiré",
      hidden: "Masqué",
    },
    clearedHelp:
      "Si le danger est encore là, « Toujours présent » le remet sur la carte.",
    routePlanner: "Évaluer un trajet",
    routeDestination: "Destination",
    routeDestinationPlaceholder:
      "Rechercher une rue, une ville, un lieu ou saisir des coordonnées...",
    routeHint:
      "Choisissez un lieu dans les suggestions, ou saisissez des coordonnées.",
    routeCheck: "Évaluer l'itinéraire",
    routeLoading: "Calcul de l'itinéraire...",
    routeError:
      "Impossible de calculer l'itinéraire. Vérifiez la position et la connexion.",
    routeServiceDown:
      "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
    routeRisk: "Risque de l'itinéraire",
    routeRiskLow: "faible",
    routeRiskModerate: "modéré",
    routeRiskHigh: "élevé",
    routeNoHazards: "Aucun danger signalé sur ce trajet.",
    noReportsNotClear: "Cela ne veut pas dire que la route est dégagée.",
    routeHazardCount: "{count} dangers signalés",
    routeOneHazard: "1 danger signalé",
    routeOneBlocked: "1 danger signalé, impassable",
    routeWithOneBlocked: ", dont un impassable",
    routeWithBlocked: ", dont {count} impassables",
    routeFromStart: "à {distance} du départ",
    routeAlternatives: "Itinéraires alternatifs",
    routeRecommended: "Itinéraire recommandé",
    routeAlternative: "Alternative",
    routeRecommendFastest: "Itinéraire le plus rapide",
    routeRecommendSameTime: "même durée",
    routeRecommendSaferOne: "Évite 1 danger signalé, {time}",
    routeRecommendSaferMany: "Évite {count} dangers signalés, {time}",
    routeRecommendSaferGeneric: "Risque signalé plus faible, {time}",
    routeMinutesShort: "min",
    routeHoursShort: "h",
    routeKmUnit: "km",
    routeScoreHelp: "Comment ce score est-il calculé ?",
    routeScoreHelpText:
      "Le score repose sur les signalements communautaires proches du trajet et leur niveau de confiance. Ces données ne sont pas officielles.",
    routeHazardDistance: "Distance du trajet",
    routeHazardAge: "Signalé",
    openGoogleMaps: "Ouvrir dans Google Maps",
    close: "Fermer",
    location: "Emplacement",
    reportLocation: "Emplacement du signalement",
    adjustLocation: "Modifier l'emplacement sur la carte",
    locationPromptTitle: "Utiliser votre position ?",
    locationPromptBody:
      "Autorisez la localisation pour ouvrir la carte près de vous. Votre dernière position est conservée uniquement sur cet appareil, sans suivi.",
    allowLocation: "Autoriser la localisation",
    testLocations: "Pour tester uniquement",
    locationOutsideTunisia:
      "Position détectée hors Tunisie (ex: Malaisie). Carte maintenue à Tunis pour tester.",
    safariLocationHint:
      "Safari requiert d'activer la localisation dans les réglages du site ou via HTTPS.",
    continueWithoutLocation: "Continuer sans localisation",
    locationRequesting: "Localisation en cours...",
    hazardType: "Type de danger",
    allTypes: "Tous les types",
    severity: "Gravité",
    allSeverities: "Toutes les gravités",
    filters: "Filtres",
    resetFilters: "Réinitialiser",
    positionUncertain:
      "Votre position est trop imprécise. Patientez un instant ou placez-vous à ciel ouvert pour que le signalement soit sur la bonne route.",
    characterCount: "Nombre de caractères",
    step: "Étape",
    next: "Continuer",
    back: "Retour",
    reviewReport: "Vérifier le signalement",
    submit: "Envoyer",
    submitting: "Envoi...",
    detailsType: "Type de danger",
    voteLabel: {
      still_there: "Toujours présent",
      cleared: "C'est dégagé",
    },
    passage: "J'ai réussi à passer",
    passageCount: "Passés",
    passageLatest: "dernier passage {age}",
    passageVehiclePrompt: "Avec quel véhicule ? (facultatif)",
    vehicleLabel: {
      car: "Voiture",
      high_vehicle: "Véhicule haut",
    },
    loading: "Chargement des signalements...",
    loadError:
      "Impossible de charger les signalements. Vérifiez votre connexion.",
    reportSuccess: "Signalement envoyé.",
    myAnswer: "Votre réponse",
    changeAnswer: "Modifier",
    answerTooFar:
      "Vous pouvez répondre seulement près du danger, à moins de 2 km.",
    answerNeedsLocation:
      "Activez votre position pour répondre : il faut être près du danger.",
    reportEnded: "Ce signalement est terminé et n'est plus sur la carte.",
    sendError: "Envoi impossible. Réessayez.",
    voteSuccess: "Réponse enregistrée.",
    reportError: "Impossible d'envoyer le signalement. Réessayez.",
    flagReport: "Signaler un contenu faux ou abusif",
    flagging: "Signalement...",
    flagSent: "Votre retour a été reçu. Merci.",
    emptyReports: "Aucun signalement ici pour le moment.",
    search: "Rechercher un lieu",
    searchPlaceholder: "Rue ou lieu",
    searchSubmit: "Rechercher",
    directions: "Itinéraire",
    searching: "Recherche...",
    searchError: "Lieu introuvable.",
    zoomIn: "Agrandir la carte",
    zoomOut: "Réduire la carte",
    mapControls: "Contrôles de la carte",
    centerLocation: "Centrer sur ma position",
    reportSiteIssue: "Signaler un problème du site",
    backToMap: "Retour à la carte",
    contact: "Nous contacter",
    sourceCode: "Code source (GitHub)",
    how: {
      title: "Comment ça marche",
      intro: "Ceux qui sont passés avant vous vous préviennent.",
      driversTitle: "Les signalements viennent des conducteurs",
      driversText:
        "Pas de la police ni d'une source officielle. Arrêtez-vous avant de signaler un danger.",
      emptyTitle: "Aucun signalement ? La route n'est pas forcément dégagée",
      emptyText:
        "Peut-être que personne n'a encore signalé le danger. Restez prudent, surtout quand il pleut.",
      confidenceTitle: "Certains signalements sont plus sûrs que d'autres",
      confidenceText: {
        confirmed: "Au moins deux personnes le confirment.",
        unconfirmed: "Une seule personne l'a signalé.",
        contested:
          "Depuis la dernière confirmation, quelqu'un est passé ou a dit que c'était dégagé.",
      },
      expiryTitle: "Les signalements disparaissent avec le temps",
      expiryText:
        "Sans nouvelle confirmation, un signalement quitte la carte après :",
      expiry: {
        flooding: "8 heures",
        blocked: "6 heures",
        accident_obstacle: "6 heures",
        other: "24 heures",
        pothole: "90 jours",
      },
      emergencyTitle: "En cas d'urgence, appelez",
      emergencyText: "T3adi? ne prévient ni les secours ni la police.",
      emergency: {
        "197": ["Police", "en ville"],
        "193": ["Garde nationale", "hors des villes"],
        "190": ["Ambulance", "SAMU"],
        "198": ["Protection civile", "incendies et secours"],
      },
    },
    privacy: {
      title: "Confidentialité",
      intro:
        "T3adi n'a ni comptes, ni publicité, ni suivi des visiteurs. Nous ne demandons jamais votre nom, votre téléphone ou votre e-mail. Voici ce que l'application enregistre et qui le reçoit.",
      sections: [
        {
          title: "Votre identifiant",
          items: [
            [
              "Ce que c'est",
              "Un code aléatoire que votre navigateur crée la première fois que vous envoyez un signalement, une réponse ou une alerte sur un contenu faux ou abusif. Il accompagne chacun de ces envois.",
            ],
            [
              "À quoi il sert",
              "À compter chaque personne une seule fois et à limiter les abus. Il ne dit rien de vous ni de votre téléphone, mais il relie vos envois entre eux. Les autres utilisateurs ne le voient pas. Si plusieurs de vos signalements sont masqués après avoir été signalés par d'autres personnes, l'envoi depuis votre appareil est suspendu pendant 30 jours.",
            ],
            [
              "Comment le supprimer",
              "Effacez les données de ce site dans votre navigateur. Le code disparaît de votre téléphone, mais ce que vous avez déjà envoyé reste sur notre serveur.",
            ],
          ],
        },
        {
          title: "Ce que notre serveur enregistre",
          items: [
            [
              "Un signalement",
              "Son lieu, son type, sa gravité et son heure, avec votre identifiant. Le lieu est la position de votre téléphone au moment où vous le faites.",
            ],
            [
              "Une réponse",
              "« Toujours présent », « C'est dégagé » ou « J'ai réussi à passer », le véhicule si vous le précisez, et l'heure, avec votre identifiant.",
            ],
            [
              "Un contenu faux ou abusif",
              "La raison et l'heure, avec votre identifiant.",
            ],
            [
              "Ce que tout le monde voit",
              "Les signalements, leurs heures, le nombre de réponses, et quand et avec quel véhicule la dernière personne est passée.",
            ],
            [
              "Pendant combien de temps",
              "Les anciens signalements quittent la carte mais restent dans notre base de données. Rien n'y est supprimé automatiquement. Chaque nuit, une copie chiffrée part vers un service de stockage externe. Nous gardons 14 copies quotidiennes et 8 hebdomadaires.",
            ],
          ],
        },
        {
          title: "Ce qui reste sur votre téléphone",
          intro: "Effacer les données de ce site supprime tout cela.",
          items: [
            [
              "Votre dernière position",
              "Pour y ouvrir la carte la prochaine fois.",
            ],
            ["Vos lieux récents", "Les 6 derniers choisis dans la recherche."],
            [
              "De quoi utiliser l'application hors ligne",
              "Les derniers signalements chargés et des parties de la carte.",
            ],
            [
              "Les signalements faits hors ligne",
              "Ils attendent sur votre téléphone et partent au retour de la connexion.",
            ],
            [
              "Vos réponses récentes",
              "Pour vous montrer ce que vous avez répondu, pendant une heure.",
            ],
            ["Vos réglages", "Votre langue, par exemple."],
          ],
        },
        {
          title: "Quand votre position est envoyée",
          intro:
            "Seulement si vous autorisez la localisation. L'application suit alors votre position tant qu'elle est ouverte, mais ne l'envoie que dans ces cas :",
          items: [
            ["Vous faites un signalement", "Votre position exacte."],
            [
              "Vous répondez à un signalement",
              "Votre position exacte, seulement pour vérifier que vous êtes à côté. Nous ne la gardons pas.",
            ],
            [
              "Vous demandez un itinéraire depuis votre position",
              "Votre position exacte. En mode conduite, elle est renvoyée si vous quittez l'itinéraire.",
            ],
            [
              "Vous cherchez un lieu",
              "Votre position arrondie à environ 1 km, pour montrer d'abord les lieux proches. Sans localisation, nous envoyons le centre de la carte.",
            ],
            [
              "Vous regardez la carte",
              "Elle s'ouvre centrée sur vous ou sur votre dernière position. Notre serveur et le service de carte reçoivent la zone affichée, et peuvent donc savoir où vous êtes. C'est pareil en mode conduite.",
            ],
            [
              "Ce que nous en gardons",
              "La position de vos signalements. Les recherches, les itinéraires et les zones affichées ne sont pas enregistrés dans notre base de données.",
            ],
          ],
        },
        {
          title: "Qui d'autre reçoit des données",
          intro:
            "Les recherches et les itinéraires passent par notre serveur. Photon et OpenRouteService ne reçoivent ni votre adresse IP ni votre identifiant.",
          items: [
            [
              "Carte : MapTiler ou OpenFreeMap",
              "La zone que vous regardez et votre adresse IP.",
            ],
            ["Polices : Google Fonts", "Votre adresse IP."],
            [
              "Recherche : Photon (komoot) ou OpenRouteService (HeiGIT)",
              "Ce que vous tapez, la position arrondie, et le point exact quand vous touchez la carte.",
            ],
            [
              "Itinéraires : OpenRouteService (HeiGIT)",
              "Le départ et la destination.",
            ],
            [
              "Résumé quotidien : Telegram",
              "Pour chaque signalement masqué automatiquement : son lieu, son type et les raisons données. Jamais votre identifiant ni votre adresse IP.",
            ],
            [
              "Google Maps",
              "L'itinéraire et votre adresse IP, seulement si vous touchez « Ouvrir dans Google Maps ». Si vous collez un lien Google Maps, notre serveur peut l'ouvrir pour vous, sans votre adresse IP.",
            ],
          ],
        },
        {
          title: "Votre adresse IP",
          items: [
            [
              "Quand vous utilisez l'application",
              "Notre serveur la reçoit, comme tout site web. Nous ne gardons pas de journal des visites, et elle n'est pas dans notre base de données.",
            ],
            [
              "Quand vous envoyez quelque chose",
              "Une forme codée de l'adresse reste dans la mémoire du serveur pour limiter les abus, jusqu'à son redémarrage.",
            ],
            [
              "Quand notre serveur a un problème",
              "Son journal d'erreurs garde l'heure, la partie du service demandée et l'erreur. Il ne garde ni votre adresse IP, ni votre identifiant, ni votre position.",
            ],
          ],
        },
      ],
      contactTitle: "Questions",
      contactText:
        "Posez-les sur la page GitHub publique du projet. Il faut un compte GitHub.",
      contactWarning:
        "Tout le monde peut lire ce que vous y écrivez. N'y mettez rien de privé, comme votre nom, votre téléphone ou votre adresse. Si le sujet est privé, dites seulement que vous voulez en parler en privé.",
      contactAction: "Poser une question sur GitHub",
    },
    type: {
      flooding: "Inondation",
      pothole: "Nid-de-poule",
      blocked: "Route coupée",
      accident_obstacle: "Accident / obstacle",
      other: "Autre",
    },
    severityLabel: {
      caution: "Attention",
      dangerous: "Dangereux",
      blocked: "Impassable",
    },
    offlineQueued:
      "Hors ligne — signalement sauvegardé, envoi à la reconnexion.",
    offlineFlushed: "Signalements envoyés ✓",
    offlineRefused: "Vos signalements enregistrés n'ont pas été envoyés.",
    deviceBlocked:
      "L'envoi depuis cet appareil est suspendu jusqu'au {date}. Vous pouvez toujours utiliser la carte et comparer les itinéraires.",
    yourLocation: "Votre position actuelle",
    routeToggle: "Évaluer l'itinéraire",
    routeToggleActive: "Quitter l'itinéraire",
    routeSearchPlaceholder: "Chercher une destination...",
    needLocationToReport:
      "Votre position est requise pour signaler depuis votre lieu.",
    reportShort: "Signaler",
    pasteLinkHint: "Vous pouvez aussi coller un lien Google Maps.",
    showMap: "Voir la carte",
    chooseTypeHint: "Choisissez le type de danger",
    chooseSeverityHint: "Choisissez la gravité",
    votePrompt: "Vous êtes passé par là ?",
    driveStart: "Démarrer",
    driveBeta: "Version bêta",
    driveStop: "Arrêter",
    driveMute: "Couper le son",
    driveUnmute: "Activer le son",
    driveSafety:
      "Ne touchez pas l'écran en conduisant. Gardez l'application ouverte pour recevoir les alertes.",
    drivePaused:
      "Les alertes étaient en pause hors de l'application. Elles reprennent.",
    driveWaitingGps: "En attente du GPS...",
    driveGpsLost: "Signal GPS perdu. Alertes en pause.",
    driveOffRoute: "Hors itinéraire. Nouveau calcul...",
    driveArrived: "Vous êtes à destination.",
    driveNothingAhead: "Aucun danger signalé",
    driveOtherHazard: "Autre danger",
    driveMetersUnit: "m",
    driveMoreHazards: "+{count} autre(s)",
    driveHint:
      "« Démarrer » vous alerte des dangers signalés devant vous. L'application ne donne pas d'indications de direction.",
    routeDetails: "Détails",
    googleMapsStopsHint:
      "Google Maps suit l'itinéraire choisi. Les étapes ajoutées servent seulement à garder le même trajet.",
    startFromHere: "Partir d'ici",
    droppedPin: "Point sur la carte",
    routeStart: "Départ",
    clearStart: "Partir de ma position",
    clearSearch: "Effacer la recherche",
    recentSearches: "Recherches récentes",
    searchUnavailable: "Recherche indisponible. Réessayez dans un instant.",
    linkError:
      "Lieu introuvable dans ce lien. Cherchez son nom ou collez ses coordonnées.",
    outsideTunisia: "Ce lieu est hors de Tunisie.",
    routeNoRoad:
      "Aucune route n'atteint ce lieu. Choisissez un point plus proche d'une route.",
    chooseStart:
      "Choisissez le départ sur la carte ou dans la recherche, puis touchez « Partir d'ici ».",
    locationDenied:
      "Localisation bloquée. Autorisez-la dans les réglages du navigateur pour ce site.",
    locationUnavailable: "Position introuvable. Activez le GPS et réessayez.",
    locationInsecure:
      "Le navigateur exige une connexion HTTPS pour partager votre position.",
    locationOutside:
      "Vous êtes hors de Tunisie, votre position ne peut pas être utilisée.",
    installApp: "Installer l'application",
    installAction: "Installer",
    installBannerText: "Accès rapide depuis votre écran d'accueil",
  },
  en: {
    appName: "T3adi?",
    menu: "Open menu",
    report: "Report a problem",
    disclaimer: "Community data, not official road status",
    chooseLanguage: "Language",
    reportTitle: "Report a problem",
    reportSafetyNote:
      "Do not use the map while driving. Report a hazard only when stopped or as a passenger.",
    reportRequiredHint: "Choose a hazard type and severity first.",
    confidenceLevel: {
      unconfirmed: "Not confirmed yet",
      confirmed: "Confirmed",
      contested: "Contested",
    },
    confidenceReason: {
      unconfirmed: "Nobody else has confirmed it.",
      confirmed: "{count} people confirm it.",
      contested:
        "Since the last confirmation, someone got through or said it was cleared.",
    },
    reportStatus: "Status",
    statusLabel: {
      active: "Active",
      resolved: "Cleared",
      expired: "Expired",
      hidden: "Hidden",
    },
    clearedHelp:
      "If the hazard is still there, “Still there” puts it back on the map.",
    routePlanner: "Evaluate a route",
    routeDestination: "Destination",
    routeDestinationPlaceholder: "Search for a street, city, or place...",
    routeHint:
      "Choose a place from the suggestions, or enter coordinates directly.",
    routeCheck: "Check route hazards",
    routeLoading: "Calculating route...",
    routeError: "Could not calculate the route. Check location and connection.",
    routeServiceDown:
      "The service is temporarily unavailable. Try again in a few minutes.",
    routeRisk: "Route risk",
    routeRiskLow: "low",
    routeRiskModerate: "moderate",
    routeRiskHigh: "high",
    routeNoHazards: "No reported hazards on this route.",
    noReportsNotClear: "That doesn't mean the road is clear.",
    routeHazardCount: "{count} reported hazards",
    routeOneHazard: "1 reported hazard",
    routeOneBlocked: "1 reported hazard, impassable",
    routeWithOneBlocked: ", 1 impassable",
    routeWithBlocked: ", {count} impassable",
    routeFromStart: "{distance} from the start",
    routeAlternatives: "Alternative routes",
    routeRecommended: "Recommended route",
    routeAlternative: "Alternative",
    routeRecommendFastest: "Fastest route",
    routeRecommendSameTime: "same time",
    routeRecommendSaferOne: "Avoids 1 reported hazard, {time}",
    routeRecommendSaferMany: "Avoids {count} reported hazards, {time}",
    routeRecommendSaferGeneric: "Lower reported risk, {time}",
    routeMinutesShort: "min",
    routeHoursShort: "h",
    routeKmUnit: "km",
    routeScoreHelp: "How is this score calculated?",
    routeScoreHelpText:
      "The score is based on nearby community reports and their confidence. These data are not official.",
    routeHazardDistance: "Distance from route",
    routeHazardAge: "Reported",
    openGoogleMaps: "Open in Google Maps",
    close: "Close",
    location: "Location",
    reportLocation: "Report location",
    adjustLocation: "Adjust location on map",
    locationPromptTitle: "Use your location?",
    locationPromptBody:
      "Allow location access to open the map near you. Your last location is stored only on this device; we do not track you.",
    allowLocation: "Allow location",
    testLocations: "For testing only",
    locationOutsideTunisia:
      "Location detected outside Tunisia (e.g. Malaysia). Map kept in Tunis for testing.",
    safariLocationHint:
      "Safari requires location permission in website settings or HTTPS over network.",
    continueWithoutLocation: "Continue without location",
    locationRequesting: "Finding your location...",
    hazardType: "Hazard type",
    allTypes: "All types",
    severity: "Severity",
    allSeverities: "All severities",
    filters: "Filters",
    resetFilters: "Reset",
    positionUncertain:
      "Your position is not precise enough yet. Wait a moment or move into the open so the report lands on the right road.",
    characterCount: "Character count",
    step: "Step",
    next: "Continue",
    back: "Back",
    reviewReport: "Review report",
    submit: "Submit",
    submitting: "Submitting...",
    detailsType: "Hazard type",
    voteLabel: {
      still_there: "Still there",
      cleared: "Cleared",
    },
    passage: "I got through",
    passageCount: "Got through",
    passageLatest: "latest {age}",
    passageVehiclePrompt: "In what vehicle? (optional)",
    vehicleLabel: {
      car: "Car",
      high_vehicle: "High vehicle",
    },
    loading: "Loading reports...",
    loadError: "Could not load the reports. Check your connection.",
    reportSuccess: "Report sent successfully.",
    myAnswer: "Your answer",
    changeAnswer: "Change",
    answerTooFar: "You can only answer near the hazard, within 2 km.",
    answerNeedsLocation:
      "Turn on your location to answer: you need to be near the hazard.",
    reportEnded: "This report has ended and is no longer on the map.",
    sendError: "Could not be sent. Try again.",
    voteSuccess: "Answer saved.",
    reportError: "The report could not be sent. Try again.",
    flagReport: "Flag as false or abusive",
    flagging: "Sending flag...",
    flagSent: "Your flag was received. Thank you.",
    emptyReports: "No reports here yet.",
    search: "Search for a place",
    searchPlaceholder: "Street or place",
    searchSubmit: "Search",
    directions: "Directions",
    searching: "Searching...",
    searchError: "That place could not be found.",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    mapControls: "Map controls",
    centerLocation: "Center on my location",
    reportSiteIssue: "Report a site issue",
    backToMap: "Back to the map",
    contact: "Contact us",
    sourceCode: "Source code (GitHub)",
    how: {
      title: "How it works",
      intro: "Whoever passed before you tells you.",
      driversTitle: "Reports come from drivers",
      driversText:
        "Not from the police or any official source. Stop the car before you report a hazard.",
      emptyTitle: "No reports? The road may still not be clear",
      emptyText:
        "Maybe nobody has reported the hazard yet. Stay careful, especially when it rains.",
      confidenceTitle: "Some reports are more certain than others",
      confidenceText: {
        confirmed: "At least two people confirm it.",
        unconfirmed: "Only one person has reported it.",
        contested:
          "Since it was last confirmed, someone got through or said it was cleared.",
      },
      expiryTitle: "Reports disappear with time",
      expiryText: "If nobody confirms it again, a report leaves the map after:",
      expiry: {
        flooding: "8 hours",
        blocked: "6 hours",
        accident_obstacle: "6 hours",
        other: "24 hours",
        pothole: "90 days",
      },
      emergencyTitle: "In an emergency, call",
      emergencyText: "T3adi? does not alert the police or rescue services.",
      emergency: {
        "197": ["Police", "in towns"],
        "193": ["National Guard", "outside towns"],
        "190": ["Ambulance", "SAMU"],
        "198": ["Civil Protection", "fire and rescue"],
      },
    },
    privacy: {
      title: "Privacy",
      intro:
        "T3adi has no accounts, no ads and no visitor tracking. We never ask for your name, phone number or email. Here is what the app stores and who receives it.",
      sections: [
        {
          title: "Your identifier",
          items: [
            [
              "What it is",
              "A random code your browser creates the first time you send a report, an answer or a flag. It goes with each of them.",
            ],
            [
              "What it is for",
              "Counting each person once and limiting abuse. It says nothing about you or your phone, but it links what you send together. Other users can't see it. If several of your reports are hidden after other people flag them, sending from your device is paused for 30 days.",
            ],
            [
              "Removing it",
              "Clear this site's data in your browser. The code disappears from your phone, but what you already sent stays on our server.",
            ],
          ],
        },
        {
          title: "What our server stores",
          items: [
            [
              "A report",
              "Its place, type, severity and time, with your identifier. The place is where your phone was when you made the report.",
            ],
            [
              "An answer",
              "“Still there”, “Cleared” or “I got through”, the vehicle if you choose one, and the time, with your identifier.",
            ],
            ["A flag", "The reason and the time, with your identifier."],
            [
              "What everyone can see",
              "Reports, their times, the number of answers, and when and in what vehicle the last person got through.",
            ],
            [
              "For how long",
              "Old reports leave the map but stay in our database. Nothing in it is deleted automatically. Every night, an encrypted copy goes to an outside storage service. We keep 14 daily and 8 weekly copies.",
            ],
          ],
        },
        {
          title: "What stays on your phone",
          intro: "Clearing this site's data deletes all of this.",
          items: [
            ["Your last position", "To open the map there next time."],
            ["Your recent places", "The last 6 you chose in search."],
            [
              "For using the app offline",
              "The last reports loaded and parts of the map.",
            ],
            [
              "Reports made offline",
              "They wait on your phone and are sent when the connection is back.",
            ],
            ["Your settings", "Your language, for example."],
            [
              "Your recent answers",
              "To show you what you answered, for an hour.",
            ],
          ],
        },
        {
          title: "When your position is sent",
          intro:
            "Only if you allow location. The app then follows your position while it is open, but sends it only in these cases:",
          items: [
            ["You make a report", "Your exact position."],
            [
              "You answer about a report",
              "Your exact position, only to check that you are near. We don't keep it.",
            ],
            [
              "You ask for a route from where you are",
              "Your exact position. In drive mode, it is sent again if you leave the route.",
            ],
            [
              "You search for a place",
              "Your position rounded to about 1 km, to show nearby places first. Without location, we send the centre of the map.",
            ],
            [
              "You look at the map",
              "It opens centred on you or your last position. Our server and the map service receive the area shown, so they can tell where you are. The same goes for driving.",
            ],
            [
              "What we keep of it",
              "The position of your reports. Searches, routes and map areas are not saved in our database.",
            ],
          ],
        },
        {
          title: "Who else receives data",
          intro:
            "Searches and routes go through our server. Photon and OpenRouteService don't receive your IP address or your identifier.",
          items: [
            [
              "Map: MapTiler or OpenFreeMap",
              "The area you look at and your IP address.",
            ],
            ["Fonts: Google Fonts", "Your IP address."],
            [
              "Search: Photon (komoot) or OpenRouteService (HeiGIT)",
              "What you type, the rounded position, and the exact point when you tap the map.",
            ],
            [
              "Routes: OpenRouteService (HeiGIT)",
              "The start and the destination.",
            ],
            [
              "Daily summary: Telegram",
              "For each report hidden automatically: its place, its type and the reasons given. Never your identifier or your IP address.",
            ],
            [
              "Google Maps",
              "The route and your IP address, only if you tap “Open in Google Maps”. If you paste a Google Maps link, our server may open it for you, without your IP address.",
            ],
          ],
        },
        {
          title: "Your IP address",
          items: [
            [
              "When you use the app",
              "Our server receives it, like any website. We keep no log of visits, and it is not in our database.",
            ],
            [
              "When you send something",
              "A coded form of it stays in the server's memory to limit abuse, until the server restarts.",
            ],
            [
              "When our server has a problem",
              "Its error log keeps the time, the part of the service that was asked for and the error. It leaves out your IP address, your identifier and your position.",
            ],
          ],
        },
      ],
      contactTitle: "Questions",
      contactText:
        "Ask us on the project's public GitHub page. You need a GitHub account.",
      contactWarning:
        "Everyone can read what you write there. Don't include private information, such as your name, phone number or address. If the matter is private, only say that you want to talk in private.",
      contactAction: "Ask on GitHub",
    },
    type: {
      flooding: "Flooding",
      pothole: "Pothole",
      blocked: "Road closure",
      accident_obstacle: "Accident / obstacle",
      other: "Other",
    },
    severityLabel: {
      caution: "Caution",
      dangerous: "Dangerous",
      blocked: "Impassable",
    },
    offlineQueued:
      "You're offline — report saved and will be sent when reconnected.",
    offlineFlushed: "Offline reports sent ✓",
    offlineRefused: "Your saved reports were not sent.",
    deviceBlocked:
      "Sending from this device is paused until {date}. You can still use the map and compare routes.",
    yourLocation: "Your current location",
    routeToggle: "Check route",
    routeToggleActive: "Exit route",
    routeSearchPlaceholder: "Search for a destination...",
    needLocationToReport:
      "Your location is needed to report from your position.",
    reportShort: "Report",
    pasteLinkHint: "You can also paste a Google Maps link.",
    showMap: "Show map",
    chooseTypeHint: "Choose the hazard type",
    chooseSeverityHint: "Choose the severity",
    votePrompt: "Have you passed here?",
    driveStart: "Start",
    driveBeta: "Beta version",
    driveStop: "Stop",
    driveMute: "Mute",
    driveUnmute: "Unmute",
    driveSafety:
      "Do not touch the screen while driving. Keep the app open to get alerts.",
    drivePaused:
      "Alerts were paused while you were outside the app. They are back on.",
    driveWaitingGps: "Waiting for GPS...",
    driveGpsLost: "GPS signal lost. Alerts are paused.",
    driveOffRoute: "Off route. Recalculating...",
    driveArrived: "You have arrived.",
    driveNothingAhead: "No reported hazard ahead",
    driveOtherHazard: "Other hazard",
    driveMetersUnit: "m",
    driveMoreHazards: "+{count} more",
    driveHint:
      "“Start” warns you about reported hazards ahead. It does not give turn-by-turn directions.",
    routeDetails: "Details",
    googleMapsStopsHint:
      "Google Maps follows the route you chose. The added stops are only there to keep the same path.",
    startFromHere: "Start from here",
    droppedPin: "Point on the map",
    routeStart: "Start",
    clearStart: "Start from my location",
    clearSearch: "Clear search",
    recentSearches: "Recent searches",
    searchUnavailable: "Search is unavailable. Try again in a moment.",
    linkError:
      "No place found in this link. Search by name or paste its coordinates.",
    outsideTunisia: "This place is outside Tunisia.",
    routeNoRoad: "No road reaches this place. Choose a point closer to a road.",
    chooseStart:
      "Choose a start on the map or in search, then tap “Start from here”.",
    locationDenied:
      "Location is blocked. Allow it for this site in your browser settings.",
    locationUnavailable: "Location not found. Turn on GPS and try again.",
    locationInsecure:
      "The browser needs an HTTPS connection to share your location.",
    locationOutside: "You are outside Tunisia, so your location can't be used.",
    installApp: "Install app",
    installAction: "Install",
    installBannerText: "Add to your home screen for quick access",
  },
} as const;

export type Translation = (typeof translations)[Language];
