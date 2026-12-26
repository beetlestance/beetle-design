/* The event handler attributes browsers have, as `on` and the event's name. A design may carry
   none of them; any other attribute that only starts with "on", such as `only-mine`, is no handler. */

const EVENTS = `
abort activate afterprint afterscriptexecute animationcancel animationend animationiteration animationstart
appinstalled auxclick beforeactivate beforecopy beforecut beforedeactivate beforeinput beforeinstallprompt
beforematch beforepaste beforeprint beforescriptexecute beforetoggle beforeunload beforexrselect begin blur
bounce cancel canplay canplaythrough cellchange change click close command contentvisibilityautostatechange
contextlost contextmenu contextrestored controlselect copy cuechange cut dataavailable datasetchanged
datasetcomplete dblclick deactivate devicemotion deviceorientation deviceorientationabsolute drag dragend
dragenter dragexit dragleave dragover dragstart drop durationchange emptied encrypted end ended
enterpictureinpicture error errorupdate fencedtreeclick filterchange finish focus focusin focusout formdata
freeze fullscreenchange fullscreenerror gamepadconnected gamepaddisconnected gesturechange gestureend
gesturestart gotpointercapture hashchange help input interest invalid keydown keypress keyup languagechange
layoutcomplete leavepictureinpicture load loadeddata loadedmetadata loadstart location losecapture
loseinterest lostpointercapture message messageerror mousedown mouseenter mouseleave mousemove mouseout
mouseover mouseup mousewheel move moveend movestart mozfullscreenchange mozfullscreenerror offline online
orientationchange overscroll pagehide pagereveal pageshow pageswap paste pause play playing pointercancel
pointerdown pointerenter pointerleave pointerlockchange pointerlockerror pointermove pointerout pointerover
pointerrawupdate pointerup popstate progress promptaction promptdismiss propertychange ratechange
readystatechange rejectionhandled repeat reset resize resizeend resizestart resume rowenter rowexit
rowsdelete rowsinserted scroll scrollend scrollsnapchange scrollsnapchanging search securitypolicyviolation
seeked seeking select selectionchange selectstart slotchange snapchanged snapchanging stalled start stop
storage submit suspend timeupdate timezonechange toggle touchcancel touchend touchmove touchstart
transitioncancel transitionend transitionrun transitionstart unhandledrejection unload
validationstatuschange visibilitychange volumechange waiting waitingforkey webkitanimationend
webkitanimationiteration webkitanimationstart webkitbeginfullscreen
webkitcurrentplaybacktargetiswirelesschanged webkitendfullscreen webkitfullscreenchange
webkitfullscreenerror webkitkeyadded webkitkeyerror webkitkeymessage webkitmouseforcechanged
webkitmouseforcedown webkitmouseforceup webkitmouseforcewillbegin webkitneedkey
webkitplaybacktargetavailabilitychanged webkitpresentationmodechanged webkittransitionend wheel zoom
`
  .split(/\s+/)
  .filter(Boolean);

const handlers = new Set(EVENTS.map((event) => `on${event}`));

export const isEventHandler = (name: string) => handlers.has(name.toLowerCase());

/** A handler written in a line of markup. */
export const handlerWritten = `\\son(?:${EVENTS.join('|')})\\s*=`;
