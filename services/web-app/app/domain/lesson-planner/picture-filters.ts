// Words that keep a picture off a slide, shared by the full lookup and the
// live preview. Kept apart from picture-lookup.server so a test that mocks the
// lookup still gets them.

/** A lead "image" that is not a picture of the thing: a map of where it is, a flag, a logo, a chart. */
export const NOT_A_PICTURE =
  /\.svg$|(^|[\s_\-(])(map|maps|locator|location|flag|logo|seal|icon|diagram|chart|coat[\s_]of[\s_]arms|incorporated[\s_]and[\s_]unincorporated)([\s_\-).]|$)/i;

/**
 * Pictures that are only ever a teacher's choice: the Holocaust and other
 * genocides, massacres, lynchings, the dead. Checked on the article, its
 * description and the file, before any model sees it (Night, Nov 22: the
 * Auschwitz selection ramp reached a slide when the second look ran out of
 * time).
 */
export const FOR_THE_TEACHER =
  /\b(holocaust|shoah|auschwitz|birkenau|treblinka|sobibor|majdanek|dachau|buchenwald|bergen[-\s_]?belsen|concentration[\s_]camps?|extermination|death[\s_]camps?|death[\s_]march|genocide|massacre|lynch(ed|ing|ings)?|pogrom|atrocit(y|ies)|corpses?|mass[\s_]graves?|execution[\s_]of)\b/i;
