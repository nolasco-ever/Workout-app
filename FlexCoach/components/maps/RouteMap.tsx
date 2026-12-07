import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import MapView, { MapStyleElement, Marker, Polyline } from 'react-native-maps';
import Svg, { Path } from 'react-native-svg';
import { endsTogether, routeArrows } from '../../data/engine/route';
import { useIsDark, useTheme } from '../../theme';

interface Props {
  points: { lat: number; lon: number }[];
  /** Live: the map follows the newest point. Otherwise it frames the whole route. */
  live?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Room kept clear of the route when framing it (the glass panel over a live map). */
  padding?: { top: number; right: number; bottom: number; left: number };
}

/** Google's map (Android) dimmed to the app's dark ground; Apple's map takes dark mode from userInterfaceStyle. */
const darkStyle = (ground: string, road: string, park: string, label: string): MapStyleElement[] => [
  { elementType: 'geometry', stylers: [{ color: ground }] },
  { elementType: 'labels.text.fill', stylers: [{ color: label }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: ground }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: road }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: park }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: road }] },
];

/** The start dot, the finish flag, and the gap between them when a run ends where it began. */
const START_SIZE = 19;
const FLAG_SIZE = 22;
const FLAG_SQUARES = 4;
const RING = 2.5;
const BESIDE_GAP = 44;
const ARROW_SIZE = 10;

/** A chequered disc with a white ring: the finish, as Strava marks it. */
const FinishFlag = () => {
  const { colors } = useTheme();
  const square = (FLAG_SIZE - RING * 2) / FLAG_SQUARES;
  return (
    <View style={{ width: FLAG_SIZE, height: FLAG_SIZE, borderRadius: FLAG_SIZE / 2, borderWidth: RING, borderColor: colors.markerRing, backgroundColor: colors.markerRing, overflow: 'hidden' }}>
      {Array.from({ length: FLAG_SQUARES }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {Array.from({ length: FLAG_SQUARES }, (__, col) => (
            <View key={col} style={{ width: square, height: square, backgroundColor: (row + col) % 2 === 0 ? colors.flagDark : colors.markerRing }} />
          ))}
        </View>
      ))}
    </View>
  );
};

/**
 * The line marking the path an outdoor run, walk or ride took (v1 #10.8),
 * drawn with Strava's cues (build 22, B22-18): the route in orange over an
 * outline, small arrows along it for the way it was run, a green dot where
 * it started and a chequered flag where it finished. When it finished back
 * at the start the flag steps to one side, so both show. While live there's
 * no flag or arrows yet: the start, and a dot with a halo for where you are.
 * It never pans or zooms by touch, so a stray tap mid-run can't move it.
 */
export const RouteMap = ({ points, live = false, style, padding }: Props) => {
  const { colors } = useTheme();
  const dark = useIsDark();
  const map = useRef<MapView>(null);
  const coords = useMemo(() => points.map(p => ({ latitude: p.lat, longitude: p.lon })), [points]);
  const first = coords[0];
  const last = coords[coords.length - 1];
  const edge = padding ?? { top: 32, right: 32, bottom: 32, left: 32 };
  const arrows = useMemo(() => (live ? [] : routeArrows(points)), [live, points]);
  const together = useMemo(() => endsTogether(points), [points]);

  useEffect(() => {
    if (!map.current || !last) return;
    if (live) map.current.animateCamera({ center: last, zoom: 16 }, { duration: 600 });
    else if (coords.length > 1) map.current.fitToCoordinates(coords, { edgePadding: edge, animated: false });
    // The camera only needs the newest point while live, and the whole line once otherwise.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live ? last?.latitude : coords.length, live ? last?.longitude : 0]);

  if (!first) return <View style={[{ backgroundColor: colors.surface }, style]} />;
  return (
    <MapView
      ref={map}
      style={style}
      initialRegion={{ latitude: last.latitude, longitude: last.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
      scrollEnabled={false}
      zoomEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      showsCompass={false}
      showsPointsOfInterests={false}
      userInterfaceStyle={dark ? 'dark' : 'light'}
      customMapStyle={Platform.OS === 'android' && dark ? darkStyle(colors.ground, colors.surfaceRaised, colors.successTint, colors.inkMuted) : undefined}
      onMapReady={() => {
        if (!live && coords.length > 1) map.current?.fitToCoordinates(coords, { edgePadding: edge, animated: false });
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Polyline coordinates={coords} strokeColor={colors.routeCasing} strokeWidth={9} lineCap="round" lineJoin="round" zIndex={0} />
      <Polyline coordinates={coords} strokeColor={colors.accent} strokeWidth={5} lineCap="round" lineJoin="round" zIndex={1} />
      {arrows.map((a, i) => (
        <Marker key={i} coordinate={{ latitude: a.lat, longitude: a.lon }} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={2}>
          <Svg width={ARROW_SIZE} height={ARROW_SIZE} viewBox="0 0 10 10" style={{ transform: [{ rotate: `${a.bearing}deg` }] }}>
            <Path d="M2 6.5 L5 3.5 L8 6.5" stroke={colors.markerRing} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </Marker>
      ))}
      <Marker coordinate={first} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={3}>
        <View style={{ width: START_SIZE, height: START_SIZE, borderRadius: START_SIZE / 2, backgroundColor: colors.success, borderWidth: RING, borderColor: colors.markerRing }} />
      </Marker>
      {coords.length > 1 &&
        (live ? (
          <Marker coordinate={last} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={4}>
            <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: colors.data, opacity: 0.15 }} />
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors.data, borderWidth: 3, borderColor: colors.ground }} />
            </View>
          </Marker>
        ) : (
          <Marker coordinate={last} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} zIndex={4}>
            {/* Back where it started: the flag sits to the left of the start dot rather than on it. */}
            <View style={{ paddingRight: together ? BESIDE_GAP : 0 }}>
              <FinishFlag />
            </View>
          </Marker>
        ))}
    </MapView>
  );
};
