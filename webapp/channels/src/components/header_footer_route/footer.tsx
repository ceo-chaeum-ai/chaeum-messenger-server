// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {useIntl} from 'react-intl';
import {useSelector} from 'react-redux';

import {getConfig} from 'mattermost-redux/selectors/entities/general';

import './footer.scss';
import ExternalLink from 'components/external_link';

// Chaeum: the server puts this address back whenever the setting is left empty. This service has its own terms,
// so the link is shown only once the setting points somewhere else.
const UPSTREAM_TERMS = 'https://mattermost.com/pl/terms-of-use/';

const Footer = () => {
    const {formatMessage} = useIntl();

    const {AboutLink, PrivacyPolicyLink, TermsOfServiceLink, HelpLink} = useSelector(getConfig);

    // Check if MMEMBED cookie is set and if so, don't show the footer
    if (document.cookie.includes('MMEMBED=1')) {
        return null;
    }

    return (
        <div className='hfroute-footer'>
            <span
                key='footer-copyright'
                className='footer-copyright'
            >
                {`© ${new Date().getFullYear()} Mattermost Inc. · 운영 채움AI`}
            </span>
            {AboutLink && (
                <ExternalLink
                    key='footer-link-about'
                    className='footer-link'
                    href={AboutLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.about', defaultMessage: 'About'})}
                </ExternalLink>
            )}
            {PrivacyPolicyLink && (
                <ExternalLink
                    key='footer-link-privacy'
                    className='footer-link'
                    href={PrivacyPolicyLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.privacy', defaultMessage: 'Privacy Policy'})}
                </ExternalLink>
            )}
            {TermsOfServiceLink && TermsOfServiceLink !== UPSTREAM_TERMS && (
                <ExternalLink
                    key='footer-link-terms'
                    className='footer-link'
                    href={TermsOfServiceLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.terms', defaultMessage: 'Terms'})}
                </ExternalLink>
            )}
            {HelpLink && (
                <ExternalLink
                    key='footer-link-help'
                    className='footer-link'
                    href={HelpLink}
                    location='footer'
                >
                    {formatMessage({id: 'web.footer.help', defaultMessage: 'Help'})}
                </ExternalLink>
            )}
        </div>
    );
};

export default Footer;
